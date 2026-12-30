import { faker } from "@faker-js/faker";
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_FEEDS,
  ANNOUNCEMENT_SOURCE_TYPES,
  ANNOUNCEMENT_STATUSES,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";

import { AnnouncementsSchedulerService } from "src/announcements/announcements-scheduler.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { announcements, userAnnouncements } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createAnnouncementFactory } from "../../../test/factory/announcement.factory";
import { createGroupFactory } from "../../../test/factory/group.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { truncateTables, truncateAllTables, cookieFor } from "../../../test/helpers/test-helpers";

import { INBOX_TITLE_FILTER_CASES } from "./announcements.controller.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

describe("AnnouncementsController (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let baseDb: DatabasePg;
  let userFactory: ReturnType<typeof createUserFactory>;
  let groupFactory: ReturnType<typeof createGroupFactory>;
  let announcementsFactory: ReturnType<typeof createAnnouncementFactory>;
  let announcementsSchedulerService: AnnouncementsSchedulerService;
  let defaultTenantId: UUIDType;

  const password = "Password123@";
  const createAnnouncementBody = (
    title = "Admin announcement",
    content = "Hello",
    groupId: string | null = null,
  ) => ({
    baseLanguage: SUPPORTED_LANGUAGES.EN,
    groupId,
    translations: [{ language: SUPPORTED_LANGUAGES.EN, title, content }],
  });
  const getFutureDateOnScheduleStep = (minutesFromNow: number) => {
    const date = new Date();
    const currentMinutes = date.getMinutes();
    const minutesToNextStep = (5 - (currentMinutes % 5)) % 5;

    date.setMinutes(currentMinutes + minutesToNextStep + minutesFromNow, 0, 0);

    return date.toISOString();
  };

  beforeAll(async () => {
    const testContext = await createE2ETest();

    app = testContext.app;
    db = app.get(DB);
    baseDb = app.get(DB_ADMIN);
    defaultTenantId = testContext.defaultTenantId;
    announcementsSchedulerService = app.get(AnnouncementsSchedulerService);

    userFactory = createUserFactory(db);
    groupFactory = createGroupFactory(db);
    announcementsFactory = createAnnouncementFactory(db);
  });

  afterEach(async () => {
    await truncateTables(db, ["announcements", "user_announcements", "group_users", "groups"]);
  });

  afterAll(async () => {
    await truncateAllTables(baseDb, db);
    await app.close();
  });

  describe("GET /api/announcements", () => {
    it("admin can fetch all announcements", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      await announcementsFactory.withEveryone().create({ authorId: admin.id });

      const adminCookies = await cookieFor(admin, app);

      const response = await request(app.getHttpServer())
        .get("/api/announcements")
        .set("Cookie", adminCookies)
        .expect(200);

      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it("student can fetch all announcements", async () => {
      const admin = await userFactory.withAdminSettings(db).create();
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();

      await announcementsFactory.withEveryone().create({ authorId: admin.id });
      await announcementsFactory.withEveryone().create({ authorId: admin.id });
      await announcementsFactory.withEveryone().create({ authorId: admin.id });

      const studentCookies = await cookieFor(student, app);

      const response = await request(app.getHttpServer())
        .get("/api/announcements")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBe(3);
    });

    it("separates admin announcements and system notifications", async () => {
      const author = await userFactory.withAdminSettings(db).create();
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();
      const otherStudent = await userFactory.withUserSettings(db).create();
      const manualAnnouncement = await announcementsFactory.withUsers([student.id]).create({
        authorId: author.id,
        audience: ANNOUNCEMENT_AUDIENCES.SELECTED_USERS,
      });
      const systemAnnouncement = await announcementsFactory.withUsers([student.id]).create({
        authorId: author.id,
        audience: ANNOUNCEMENT_AUDIENCES.SELECTED_USERS,
        sourceType: ANNOUNCEMENT_SOURCE_TYPES.COURSE_CHAT,
      });
      await announcementsFactory.withUsers([otherStudent.id]).create({
        authorId: author.id,
        audience: ANNOUNCEMENT_AUDIENCES.SELECTED_USERS,
        sourceType: ANNOUNCEMENT_SOURCE_TYPES.COURSE_DUE_DATE_REMINDER,
      });

      const studentCookies = await cookieFor(student, app);
      const [allResponse, adminResponse, systemResponse] = await Promise.all([
        request(app.getHttpServer())
          .get("/api/announcements")
          .query({ feed: ANNOUNCEMENT_FEEDS.ALL })
          .set("Cookie", studentCookies)
          .expect(200),
        request(app.getHttpServer())
          .get("/api/announcements")
          .query({ feed: ANNOUNCEMENT_FEEDS.ADMIN_ANNOUNCEMENTS })
          .set("Cookie", studentCookies)
          .expect(200),
        request(app.getHttpServer())
          .get("/api/announcements")
          .query({ feed: ANNOUNCEMENT_FEEDS.SYSTEM })
          .set("Cookie", studentCookies)
          .expect(200),
      ]);

      expect(adminResponse.body.data.map(({ id }: { id: string }) => id)).toEqual([
        manualAnnouncement.id,
      ]);
      expect(systemResponse.body.data.map(({ id }: { id: string }) => id)).toEqual([
        systemAnnouncement.id,
      ]);
      expect(allResponse.body.data.map(({ id }: { id: string }) => id)).toEqual(
        expect.arrayContaining([manualAnnouncement.id, systemAnnouncement.id]),
      );
      expect(allResponse.body.data).toHaveLength(2);
    });

    it("admin sees all manual announcements but only personally relevant system notifications", async () => {
      const author = await userFactory.withAdminSettings(db).create();
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();
      const student = await userFactory.withUserSettings(db).create();
      const group = await groupFactory.create();
      const untargetedManualAnnouncement = await announcementsFactory
        .withGroup(group.id)
        .create({ authorId: author.id, audience: ANNOUNCEMENT_AUDIENCES.SELECTED_USERS });
      const relevantSystemAnnouncement = await announcementsFactory.withUsers([admin.id]).create({
        authorId: author.id,
        audience: ANNOUNCEMENT_AUDIENCES.SELECTED_USERS,
        sourceType: ANNOUNCEMENT_SOURCE_TYPES.LIVE_TRAINING,
        sourceId: faker.string.uuid(),
      });
      await announcementsFactory.withUsers([student.id]).create({
        authorId: author.id,
        audience: ANNOUNCEMENT_AUDIENCES.SELECTED_USERS,
        sourceType: ANNOUNCEMENT_SOURCE_TYPES.LIVE_TRAINING,
        sourceId: faker.string.uuid(),
      });

      const adminCookies = await cookieFor(admin, app);
      const manualResponse = await request(app.getHttpServer())
        .get("/api/announcements")
        .query({ feed: ANNOUNCEMENT_FEEDS.ADMIN_ANNOUNCEMENTS })
        .set("Cookie", adminCookies)
        .expect(200);
      const systemResponse = await request(app.getHttpServer())
        .get("/api/announcements")
        .query({ feed: ANNOUNCEMENT_FEEDS.SYSTEM })
        .set("Cookie", adminCookies)
        .expect(200);

      expect(manualResponse.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: untargetedManualAnnouncement.id, isRead: null }),
        ]),
      );
      expect(systemResponse.body.data).toEqual([
        expect.objectContaining({ id: relevantSystemAnnouncement.id, isRead: false }),
      ]);
    });

    it("content creator sees own and delivered manual announcements but not historical announcements from other authors", async () => {
      const author = await userFactory.withAdminSettings(db).create();
      const student = await userFactory.withUserSettings(db).create();
      const historicalAnnouncement = await announcementsFactory.withUsers([student.id]).create({
        authorId: author.id,
      });
      const contentCreator = await userFactory
        .withCredentials({ password })
        .withContentCreatorSettings(db)
        .create();
      const ownAnnouncement = await announcementsFactory.withUsers([student.id]).create({
        authorId: contentCreator.id,
      });
      const deliveredAnnouncement = await announcementsFactory
        .withUsers([contentCreator.id])
        .create({ authorId: author.id });

      const response = await request(app.getHttpServer())
        .get("/api/announcements")
        .query({ feed: ANNOUNCEMENT_FEEDS.ADMIN_ANNOUNCEMENTS })
        .set("Cookie", await cookieFor(contentCreator, app))
        .expect(200);

      expect(response.body.data.map(({ id }: { id: string }) => id)).toEqual(
        expect.arrayContaining([ownAnnouncement.id, deliveredAnnouncement.id]),
      );
      expect(response.body.data.map(({ id }: { id: string }) => id)).not.toContain(
        historicalAnnouncement.id,
      );
      expect(
        response.body.data.find(({ id }: { id: string }) => id === ownAnnouncement.id).isRead,
      ).toBeNull();
      expect(
        response.body.data.find(({ id }: { id: string }) => id === deliveredAnnouncement.id).isRead,
      ).toBe(false);
    });

    it("admin group members receive personal read state", async () => {
      const author = await userFactory.withAdminSettings(db).create();
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();
      const group = await groupFactory.withMembers([admin.id]).create();
      const announcement = await announcementsFactory.withGroup(group.id).create({
        authorId: author.id,
        audience: ANNOUNCEMENT_AUDIENCES.SELECTED_USERS,
      });

      const response = await request(app.getHttpServer())
        .get("/api/announcements")
        .query({ feed: ANNOUNCEMENT_FEEDS.ADMIN_ANNOUNCEMENTS })
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(response.body.data).toEqual([
        expect.objectContaining({ id: announcement.id, isRead: false }),
      ]);
    });

    it("unauthenticated request returns 401", async () => {
      await request(app.getHttpServer()).get("/api/announcements").expect(401);
    });

    it("returns announcement in requested language", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();
      const adminCookies = await cookieFor(admin, app);
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();
      const studentCookies = await cookieFor(student, app);

      await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", adminCookies)
        .send({
          baseLanguage: SUPPORTED_LANGUAGES.EN,
          groupId: null,
          translations: [
            {
              language: SUPPORTED_LANGUAGES.EN,
              title: "English title",
              content: "English content",
            },
            {
              language: SUPPORTED_LANGUAGES.PL,
              title: "Polski tytul",
              content: "Polska tresc",
            },
          ],
        })
        .expect(201);

      const response = await request(app.getHttpServer())
        .get("/api/announcements")
        .query({ language: SUPPORTED_LANGUAGES.PL })
        .set("Cookie", studentCookies)
        .expect(200);

      expect(response.body.data[0].title).toBe("Polski tytul");
      expect(response.body.data[0].content).toBe("Polska tresc");
      expect(response.body.data[0].baseLanguage).toBe(SUPPORTED_LANGUAGES.EN);
      expect(response.body.data[0].availableLocales).toEqual(
        expect.arrayContaining([SUPPORTED_LANGUAGES.EN, SUPPORTED_LANGUAGES.PL]),
      );
    });
  });

  describe("GET /api/announcements/unread", () => {
    it("returns unread count for a user", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();

      await announcementsFactory.withEveryone().create({ authorId: admin.id });

      const studentCookies = await cookieFor(student, app);

      const response = await request(app.getHttpServer())
        .get("/api/announcements/unread")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(typeof response.body.data.unreadCount).toBe("number");
    });

    it("unauthenticated request returns 401", async () => {
      await request(app.getHttpServer()).get("/api/announcements/unread").expect(401);
    });
  });

  describe("GET /api/announcements/user/me", () => {
    it("returns announcements for the current user", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();

      await announcementsFactory.withEveryone().create({ authorId: admin.id });

      const studentCookies = await cookieFor(student, app);
      const response = await request(app.getHttpServer())
        .get("/api/announcements/user/me")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it("returns empty array for user with no announcements", async () => {
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();

      const studentCookies = await cookieFor(student, app);

      const response = await request(app.getHttpServer())
        .get("/api/announcements/user/me")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBe(0);
    });

    it("stundent sees announcements for his groups", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();
      const group = await groupFactory.withMembers([student.id]).create();

      await announcementsFactory.withGroup(group.id).create({ authorId: admin.id });
      await announcementsFactory.withEveryone().create({ authorId: admin.id });

      const studentCookies = await cookieFor(student, app);

      const response = await request(app.getHttpServer())
        .get("/api/announcements/user/me")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBe(2);
    });

    it("student does not see announcements for other groups", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();
      const group = await groupFactory.create();

      await announcementsFactory.withGroup(group.id).create({ authorId: admin.id });
      await announcementsFactory.withEveryone().create({ authorId: admin.id });

      const studentCookies = await cookieFor(student, app);

      const response = await request(app.getHttpServer())
        .get("/api/announcements/user/me")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBe(1);
    });

    it.each(INBOX_TITLE_FILTER_CASES)(
      "finds an announcement by the $filter the reader sees in the base-language fallback",
      async ({ filter }) => {
        const admin = await userFactory
          .withCredentials({ password })
          .withAdminSettings(db)
          .create();
        const student = await userFactory
          .withCredentials({ password })
          .withUserSettings(db)
          .create();
        const studentCookies = await cookieFor(student, app);
        await request(app.getHttpServer())
          .post("/api/announcements")
          .set("Cookie", await cookieFor(admin, app))
          .send(createAnnouncementBody("Quarterly update"))
          .expect(201);

        const response = await request(app.getHttpServer())
          .get("/api/announcements/user/me")
          .query({ language: SUPPORTED_LANGUAGES.PL, [filter]: "Quarterly" })
          .set("Cookie", studentCookies)
          .expect(200);

        expect(response.body.data).toEqual([
          expect.objectContaining({ title: "Quarterly update" }),
        ]);
      },
    );

    it("unauthenticated request returns 401", async () => {
      await request(app.getHttpServer()).get("/api/announcements/user/me").expect(401);
    });
  });

  describe("POST /api/announcements", () => {
    it("admin can create announcement", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const adminCookies = await cookieFor(admin, app);

      await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", adminCookies)
        .send(createAnnouncementBody())
        .expect(201);
    });

    it("content creator can create announcement", async () => {
      const creator = await userFactory
        .withCredentials({ password })
        .withContentCreatorSettings(db)
        .create();

      const creatorCookies = await cookieFor(creator, app);

      await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", creatorCookies)
        .send(createAnnouncementBody("Content creator announcement"))
        .expect(201);
    });

    it("admin can create group-specific announcement", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const group = await groupFactory.create();

      const adminCookies = await cookieFor(admin, app);

      await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", adminCookies)
        .send(createAnnouncementBody("Group announcement", "Hello group", group.id))
        .expect(201);
    });

    it("rejects an unknown group without leaving a half-created announcement behind", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const response = await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", await cookieFor(admin, app))
        .send(createAnnouncementBody("Group announcement", "Hello group", faker.string.uuid()))
        .expect(404);

      expect(response.body.message).toBe("adminGroupsView.updateGroup.groupNotFound");
      expect(await baseDb.select({ id: announcements.id }).from(announcements)).toEqual([]);
    });

    it("rejects announcement without base language translation", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const adminCookies = await cookieFor(admin, app);

      await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", adminCookies)
        .send({
          baseLanguage: SUPPORTED_LANGUAGES.EN,
          groupId: null,
          translations: [
            {
              language: SUPPORTED_LANGUAGES.PL,
              title: "Polski tytul",
              content: "Polska tresc",
            },
          ],
        })
        .expect(400);
    });

    it("rejects announcement with duplicate translation languages", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const adminCookies = await cookieFor(admin, app);

      await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", adminCookies)
        .send({
          baseLanguage: SUPPORTED_LANGUAGES.EN,
          groupId: null,
          translations: [
            { language: SUPPORTED_LANGUAGES.EN, title: "Title", content: "Content" },
            { language: SUPPORTED_LANGUAGES.EN, title: "Other title", content: "Other content" },
          ],
        })
        .expect(400);
    });

    it("rejects empty title and content", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const adminCookies = await cookieFor(admin, app);

      await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", adminCookies)
        .send(createAnnouncementBody("", ""))
        .expect(400);
    });

    it("rejects title longer than 120 characters", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const adminCookies = await cookieFor(admin, app);

      await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", adminCookies)
        .send(createAnnouncementBody("a".repeat(121), "Content"))
        .expect(400);
    });

    it("student cannot create announcement (403)", async () => {
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();

      const studentCookies = await cookieFor(student, app);

      await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", studentCookies)
        .send(createAnnouncementBody("Bad", "nope"))
        .expect(403);
    });

    it("publishes due scheduled announcement and creates user notifications", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create({
        tenantId: defaultTenantId,
      });
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create({
        tenantId: defaultTenantId,
      });
      const adminCookies = await cookieFor(admin, app);

      const response = await request(app.getHttpServer())
        .post("/api/announcements")
        .set("Cookie", adminCookies)
        .send({
          ...createAnnouncementBody("Scheduled announcement", "Scheduled content"),
          scheduledAt: getFutureDateOnScheduleStep(10),
        })
        .expect(201);
      const announcementId = response.body.data.id;

      await db
        .update(announcements)
        .set({ scheduledAt: new Date(Date.now() - 60 * 1000).toISOString() })
        .where(eq(announcements.id, announcementId));

      await expect(announcementsSchedulerService.publishDueScheduledAnnouncements()).resolves.toBe(
        1,
      );

      const [publishedAnnouncement] = await db
        .select()
        .from(announcements)
        .where(eq(announcements.id, announcementId));
      const [studentNotification] = await db
        .select()
        .from(userAnnouncements)
        .where(eq(userAnnouncements.userId, student.id));

      expect(publishedAnnouncement.status).toBe(ANNOUNCEMENT_STATUSES.PUBLISHED);
      expect(publishedAnnouncement.publishedAt).not.toBeNull();
      expect(studentNotification).toMatchObject({
        announcementId,
        userId: student.id,
        isRead: false,
      });
    });
  });

  describe("PATCH /api/announcements/read-all", () => {
    it("user can mark all announcements as read", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();

      await announcementsFactory.withEveryone().create({ authorId: admin.id });
      await announcementsFactory.withEveryone().create({ authorId: admin.id });

      const studentCookies = await cookieFor(student, app);

      const response = await request(app.getHttpServer())
        .patch("/api/announcements/read-all")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(response.body.data.updatedCount).toBe(2);

      const unreadResponse = await request(app.getHttpServer())
        .get("/api/announcements/unread")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(unreadResponse.body.data.unreadCount).toBe(0);
    });
  });

  describe("PATCH /api/announcements/:id/read", () => {
    it("user can mark announcement as read", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();

      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();

      const announcement = await announcementsFactory.withEveryone().create({
        authorId: admin.id,
      });

      const studentCookies = await cookieFor(student, app);

      await request(app.getHttpServer())
        .patch(`/api/announcements/${announcement.id}/read`)
        .set("Cookie", studentCookies)
        .expect(200);
    });

    it("marking non-existent announcement returns 404", async () => {
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();

      const studentCookies = await cookieFor(student, app);

      const randomId = faker.string.uuid();

      await request(app.getHttpServer())
        .patch(`/api/announcements/${randomId}/read`)
        .set("Cookie", studentCookies)
        .expect(400);
    });
  });

  describe("DELETE /api/announcements/:id", () => {
    it("admin can soft delete an announcement", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();

      const announcement = await announcementsFactory.withEveryone().create({ authorId: admin.id });

      const adminCookies = await cookieFor(admin, app);
      const studentCookies = await cookieFor(student, app);

      await request(app.getHttpServer())
        .delete(`/api/announcements/${announcement.id}`)
        .set("Cookie", adminCookies)
        .expect(200);

      const userAnnouncementsResponse = await request(app.getHttpServer())
        .get("/api/announcements/user/me")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(userAnnouncementsResponse.body.data).toHaveLength(0);

      const unreadResponse = await request(app.getHttpServer())
        .get("/api/announcements/unread")
        .set("Cookie", studentCookies)
        .expect(200);

      expect(unreadResponse.body.data.unreadCount).toBe(0);
    });

    it("student cannot delete announcement", async () => {
      const admin = await userFactory.withCredentials({ password }).withAdminSettings(db).create();
      const student = await userFactory.withCredentials({ password }).withUserSettings(db).create();
      const announcement = await announcementsFactory.withEveryone().create({ authorId: admin.id });

      const studentCookies = await cookieFor(student, app);

      await request(app.getHttpServer())
        .delete(`/api/announcements/${announcement.id}`)
        .set("Cookie", studentCookies)
        .expect(403);
    });
  });
});
