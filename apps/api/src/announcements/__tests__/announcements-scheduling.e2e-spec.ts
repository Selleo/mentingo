import { randomUUID } from "node:crypto";

import {
  ANNOUNCEMENT_EMAIL_TEMPLATES,
  ANNOUNCEMENT_SOURCE_TYPES,
  ANNOUNCEMENT_STATUSES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { asc, eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { AnnouncementsSchedulerService } from "src/announcements/announcements-scheduler.service";
import { AnnouncementPublishedEvent } from "src/events";
import { announcements, groupUsers } from "src/storage/schema";

import {
  announcementTranslation,
  arrangeGroupWithMembers,
  arrangeOtherAnnouncementsTenant,
  arrangeSignedInAnnouncementUser,
  asDefaultAnnouncementsTenant,
  buildAnnouncementBody,
  createAnnouncementAs,
  fetchUnreadAnnouncementsCount,
  findAnnouncementRecipientIds,
  makeScheduledAnnouncementDue,
} from "../../../test/helpers/announcements";
import { getFutureScheduleStep } from "../../../test/helpers/live-training";
import {
  arrangeUserWithRole,
  createUserManagementTestContext,
  findOutboxPayloads,
  resetUserManagementTenant,
} from "../../../test/helpers/user-management";

import {
  EXISTING_SOURCE_ANNOUNCEMENTS,
  INVALID_SCHEDULES,
  INVALID_SCHEDULE_SCENARIOS,
  ORIGINAL_SOURCE_TITLE,
  SOURCE_RESCHEDULE_SCENARIOS,
  SOURCE_SCHEDULES,
  UPDATED_SOURCE_TITLE,
} from "./announcements-scheduling.scenarios";

import type { AnnouncementsTenant } from "../../../test/helpers/announcements";
import type { UserManagementTestContext } from "../../../test/helpers/user-management";
import type { CreateSystemAnnouncementInput } from "src/announcements/types/announcement-source.types";
import type { UUIDType } from "src/common";

const MINUTE_MS = 60 * 1000;

type PublishedEventPayload = { announcementPublishedData: { announcementId: UUIDType } };

describe("Announcement scheduling (e2e)", () => {
  let context: UserManagementTestContext;
  let tenant: AnnouncementsTenant;
  let announcementsSchedulerService: AnnouncementsSchedulerService;

  beforeAll(async () => {
    context = await createUserManagementTestContext();
    tenant = asDefaultAnnouncementsTenant(context);
    announcementsSchedulerService = context.app.get(AnnouncementsSchedulerService);
  });

  beforeEach(async () => {
    await resetUserManagementTenant(context);
  });

  afterEach(async () => {
    await resetUserManagementTenant(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  const findPublishedEventAnnouncementIds = async () => {
    const payloads = await findOutboxPayloads<PublishedEventPayload>(
      context,
      AnnouncementPublishedEvent,
    );

    return payloads.map(
      ({ announcementPublishedData }) => announcementPublishedData.announcementId,
    );
  };

  const findAnnouncementState = async (announcementId: UUIDType) => {
    const [announcement] = await context.dbAdmin
      .select({
        status: announcements.status,
        publishedAt: announcements.publishedAt,
        deletedAt: announcements.deletedAt,
      })
      .from(announcements)
      .where(eq(announcements.id, announcementId));

    return announcement;
  };

  describe("announcements scheduled by an author", () => {
    const arrangeAuthorAndStudent = async () => ({
      author: await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN),
      student: await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT),
    });

    it.each(INVALID_SCHEDULE_SCENARIOS)(
      "rejects a schedule $schedule",
      async ({ schedule, expectedMessage }) => {
        const { author } = await arrangeAuthorAndStudent();
        const scheduledAt = match(schedule)
          .with(INVALID_SCHEDULES.IN_THE_PAST, () => getFutureScheduleStep(-30))
          .with(INVALID_SCHEDULES.OFF_THE_FIVE_MINUTE_STEP, () =>
            new Date(new Date(getFutureScheduleStep(30)).getTime() + MINUTE_MS).toISOString(),
          )
          .exhaustive();

        const response = await request(context.app.getHttpServer())
          .post("/api/announcements")
          .set("Cookie", author.cookie)
          .send(buildAnnouncementBody({ scheduledAt }))
          .expect(400);

        expect(response.body.message).toBe(expectedMessage);
        expect(await context.dbAdmin.select().from(announcements)).toEqual([]);
      },
    );

    it("holds a scheduled announcement back from its audience until it is due", async () => {
      const { author, student } = await arrangeAuthorAndStudent();
      const scheduledAt = getFutureScheduleStep(30);

      const announcement = await createAnnouncementAs(
        tenant,
        author,
        buildAnnouncementBody({ scheduledAt }),
      );

      expect(announcement).toMatchObject({
        status: ANNOUNCEMENT_STATUSES.SCHEDULED,
        publishedAt: null,
      });
      await expect(announcementsSchedulerService.publishDueScheduledAnnouncements()).resolves.toBe(
        0,
      );
      expect(await findAnnouncementState(announcement.id)).toEqual({
        status: ANNOUNCEMENT_STATUSES.SCHEDULED,
        publishedAt: null,
        deletedAt: null,
      });
      expect(await findAnnouncementRecipientIds(tenant, announcement.id)).toEqual([]);
      expect(await fetchUnreadAnnouncementsCount(tenant, student)).toBe(0);
      expect(await findPublishedEventAnnouncementIds()).toEqual([]);
    });

    it("publishes a due announcement to its audience only once", async () => {
      const { author, student } = await arrangeAuthorAndStudent();
      const announcement = await createAnnouncementAs(
        tenant,
        author,
        buildAnnouncementBody({ scheduledAt: getFutureScheduleStep(30) }),
      );
      await makeScheduledAnnouncementDue(tenant, announcement.id);

      await expect(announcementsSchedulerService.publishDueScheduledAnnouncements()).resolves.toBe(
        1,
      );
      await expect(announcementsSchedulerService.publishDueScheduledAnnouncements()).resolves.toBe(
        0,
      );

      expect(await findAnnouncementState(announcement.id)).toEqual({
        status: ANNOUNCEMENT_STATUSES.PUBLISHED,
        publishedAt: expect.any(String),
        deletedAt: null,
      });
      expect(await findAnnouncementRecipientIds(tenant, announcement.id)).toEqual([
        student.user.id,
      ]);
      expect(await findPublishedEventAnnouncementIds()).toEqual([announcement.id]);
    });

    it("delivers a scheduled group announcement to the members the group has when it goes out", async () => {
      const { author, student } = await arrangeAuthorAndStudent();
      const group = await arrangeGroupWithMembers(tenant, []);
      const announcement = await createAnnouncementAs(
        tenant,
        author,
        buildAnnouncementBody({ groupId: group.id, scheduledAt: getFutureScheduleStep(30) }),
      );
      await context.runAsTenant(context.tenantId, () =>
        context.db.insert(groupUsers).values({ groupId: group.id, userId: student.user.id }),
      );
      await makeScheduledAnnouncementDue(tenant, announcement.id);

      await announcementsSchedulerService.publishDueScheduledAnnouncements();

      expect(await findAnnouncementRecipientIds(tenant, announcement.id)).toEqual([
        student.user.id,
      ]);
    });

    it("never publishes a scheduled announcement that was deleted", async () => {
      const { author, student } = await arrangeAuthorAndStudent();
      const announcement = await createAnnouncementAs(
        tenant,
        author,
        buildAnnouncementBody({ scheduledAt: getFutureScheduleStep(30) }),
      );
      await request(context.app.getHttpServer())
        .delete(`/api/announcements/${announcement.id}`)
        .set("Cookie", author.cookie)
        .expect(200);
      await makeScheduledAnnouncementDue(tenant, announcement.id);

      await expect(announcementsSchedulerService.publishDueScheduledAnnouncements()).resolves.toBe(
        0,
      );

      expect(await findAnnouncementState(announcement.id)).toMatchObject({
        status: ANNOUNCEMENT_STATUSES.SCHEDULED,
        publishedAt: null,
      });
      expect(await fetchUnreadAnnouncementsCount(tenant, student)).toBe(0);
    });

    it("publishes the due announcements of every organization to that organization's users", async () => {
      const otherTenant = await arrangeOtherAnnouncementsTenant(context);
      const scheduledByTenant = await Promise.all(
        [tenant, otherTenant].map(async (organization) => {
          const author = await arrangeSignedInAnnouncementUser(
            organization,
            SYSTEM_ROLE_SLUGS.ADMIN,
          );
          const student = await arrangeUserWithRole(organization, SYSTEM_ROLE_SLUGS.STUDENT);
          const announcement = await createAnnouncementAs(
            organization,
            author,
            buildAnnouncementBody({ scheduledAt: getFutureScheduleStep(30) }),
          );
          await makeScheduledAnnouncementDue(organization, announcement.id);

          return { organization, announcementId: announcement.id, studentId: student.id };
        }),
      );

      await expect(announcementsSchedulerService.publishDueScheduledAnnouncements()).resolves.toBe(
        2,
      );

      for (const { organization, announcementId, studentId } of scheduledByTenant) {
        expect(await findAnnouncementRecipientIds(organization, announcementId)).toEqual([
          studentId,
        ]);
      }
    });
  });

  describe("announcements scheduled for a source", () => {
    const buildSourceAnnouncement = (
      authorId: UUIDType,
      sourceId: UUIDType,
      title: string,
      scheduledAt: string | null,
    ): CreateSystemAnnouncementInput => ({
      translations: [announcementTranslation(SUPPORTED_LANGUAGES.EN, title)],
      baseLanguage: SUPPORTED_LANGUAGES.EN,
      authorId,
      scheduledAt,
      sendEmail: false,
      emailTemplate: ANNOUNCEMENT_EMAIL_TEMPLATES.LIVE_TRAINING_REMINDER,
      sourceType: ANNOUNCEMENT_SOURCE_TYPES.LIVE_TRAINING,
      sourceId,
    });

    const findSourceAnnouncements = async (sourceId: UUIDType) => {
      const rows = await context.dbAdmin
        .select({
          id: announcements.id,
          status: announcements.status,
          deletedAt: announcements.deletedAt,
          title: announcements.title,
        })
        .from(announcements)
        .where(eq(announcements.sourceId, sourceId))
        .orderBy(asc(announcements.createdAt));

      return rows.map(({ id, status, deletedAt, title }) => ({
        id,
        status,
        isDeleted: deletedAt !== null,
        title: title[SUPPORTED_LANGUAGES.EN],
      }));
    };

    const inTenant = <T>(callback: () => Promise<T>) =>
      context.runAsTenant(context.tenantId, callback);

    it.each(SOURCE_RESCHEDULE_SCENARIOS)(
      "rescheduling a source with $existing announcement $schedule $outcome",
      async ({ existing, schedule, expectedRows }) => {
        const author = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
        const sourceId = randomUUID();
        const original = await match(existing)
          .with(EXISTING_SOURCE_ANNOUNCEMENTS.NONE, async () => null)
          .with(EXISTING_SOURCE_ANNOUNCEMENTS.PENDING, () =>
            inTenant(() =>
              announcementsSchedulerService.createSystemAnnouncement(
                buildSourceAnnouncement(
                  author.id,
                  sourceId,
                  ORIGINAL_SOURCE_TITLE,
                  getFutureScheduleStep(30),
                ),
              ),
            ),
          )
          .with(EXISTING_SOURCE_ANNOUNCEMENTS.PUBLISHED, () =>
            inTenant(() =>
              announcementsSchedulerService.createSystemAnnouncement(
                buildSourceAnnouncement(author.id, sourceId, ORIGINAL_SOURCE_TITLE, null),
              ),
            ),
          )
          .exhaustive();
        const newScheduledAt = match(schedule)
          .with(SOURCE_SCHEDULES.LATER, () => getFutureScheduleStep(60))
          .with(SOURCE_SCHEDULES.DUE, () => getFutureScheduleStep(-30))
          .with(SOURCE_SCHEDULES.NONE, () => null)
          .exhaustive();

        await inTenant(() =>
          announcementsSchedulerService.updateScheduledSourceAnnouncement(
            buildSourceAnnouncement(author.id, sourceId, UPDATED_SOURCE_TITLE, newScheduledAt),
          ),
        );

        const sourceAnnouncements = await findSourceAnnouncements(sourceId);
        expect(
          sourceAnnouncements.map(({ id, status, isDeleted, title }) => ({
            status,
            isDeleted,
            title,
            isOriginal: id === original?.id,
          })),
        ).toEqual(expectedRows);
      },
    );

    it("cancels only the pending announcement of a source", async () => {
      const author = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
      const sourceId = randomUUID();
      const published = await inTenant(() =>
        announcementsSchedulerService.createSystemAnnouncement(
          buildSourceAnnouncement(author.id, sourceId, ORIGINAL_SOURCE_TITLE, null),
        ),
      );
      const pending = await inTenant(() =>
        announcementsSchedulerService.createSystemAnnouncement(
          buildSourceAnnouncement(
            author.id,
            sourceId,
            UPDATED_SOURCE_TITLE,
            getFutureScheduleStep(30),
          ),
        ),
      );

      await inTenant(() =>
        announcementsSchedulerService.cancelScheduledSourceAnnouncement({
          sourceType: ANNOUNCEMENT_SOURCE_TYPES.LIVE_TRAINING,
          sourceId,
        }),
      );

      expect(await findSourceAnnouncements(sourceId)).toEqual([
        {
          id: published.id,
          status: ANNOUNCEMENT_STATUSES.PUBLISHED,
          isDeleted: false,
          title: ORIGINAL_SOURCE_TITLE,
        },
        {
          id: pending.id,
          status: ANNOUNCEMENT_STATUSES.SCHEDULED,
          isDeleted: true,
          title: UPDATED_SOURCE_TITLE,
        },
      ]);
    });

    it("publishes a pending announcement immediately and only once", async () => {
      const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
      const student = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
      const announcement = await createAnnouncementAs(
        tenant,
        author,
        buildAnnouncementBody({ scheduledAt: getFutureScheduleStep(30) }),
      );

      const firstPublication = await inTenant(() =>
        announcementsSchedulerService.publishAnnouncementNow(announcement.id),
      );
      const secondPublication = await inTenant(() =>
        announcementsSchedulerService.publishAnnouncementNow(announcement.id),
      );

      expect({ firstPublication, secondPublication }).toEqual({
        firstPublication: { id: announcement.id },
        secondPublication: null,
      });
      expect(await findAnnouncementRecipientIds(tenant, announcement.id)).toEqual([student.id]);
      expect(await findPublishedEventAnnouncementIds()).toEqual([announcement.id]);
    });
  });
});
