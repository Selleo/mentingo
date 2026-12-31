import { randomUUID } from "node:crypto";

import { LESSON_TYPES, TENANT_STATUSES } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { outboxEvents, tenants } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createAiMentorLessonFactory } from "../../../test/factory/ai-mentor-lesson.factory";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createLessonFactory } from "../../../test/factory/lesson.factory";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createTenantFactory } from "../../../test/factory/tenant.factory";
import { issueIntegrationKey } from "../../../test/helpers/integration-keys";
import { truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  ACCESS_END_STATES,
  ACCESS_ENDED_PAGE_URL,
  ACCESS_ENDED_PAGE_SCENARIOS,
  INVALID_ACCESS_ENDED_PAGE_URLS,
} from "./tenant-access-ended.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg } from "src/common";

type AccessEndState = (typeof ACCESS_END_STATES)[keyof typeof ACCESS_END_STATES];

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const accessEndsAtFor = (accessEnd: AccessEndState) =>
  match(accessEnd)
    .with(ACCESS_END_STATES.PASSED, () => new Date(Date.now() - ONE_DAY_MS).toISOString())
    .with(ACCESS_END_STATES.AHEAD, () => new Date(Date.now() + ONE_DAY_MS).toISOString())
    .with(ACCESS_END_STATES.NOT_SET, () => null)
    .exhaustive();

describe("Tenant access ended (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;

  const uniqueTenantHost = () => `https://access-ended-${randomUUID()}.local`;

  const arrangeEndedTenant = (accessEndedPageUrl: string | null = ACCESS_ENDED_PAGE_URL) =>
    createTenantFactory(dbAdmin).create({
      status: TENANT_STATUSES.INACTIVE,
      accessEndsAt: accessEndsAtFor(ACCESS_END_STATES.PASSED),
      accessEndedPageUrl,
    });

  const issueKey = (isManaging: boolean) => issueIntegrationKey({ app, dbAdmin, isManaging });

  beforeAll(async () => {
    const { app: testApp } = await createE2ETest();

    app = testApp;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateAllTables(dbAdmin, db);
    await createSettingsFactory(db).create({ userId: null });
  });

  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });

  it.each([true, false])(
    "scopes and deduplicates voice threshold events for managing keys (%s)",
    async (managing) => {
      const { admin, apiKey } = await issueKey(managing);
      const body = {
        eventId: randomUUID(),
        type: "entitlement.threshold_reached",
        feature: "voice_mentor",
        threshold: 80,
        usedSeconds: 80,
        totalSeconds: 100,
        occurredAt: new Date().toISOString(),
      };
      const post = () =>
        request(app.getHttpServer())
          .post(`/api/integration/tenants/${admin.tenantId}/entitlements/events`)
          .set("X-API-Key", apiKey)
          .send(body);
      await post().expect(managing ? 200 : 404);
      await post().expect(managing ? 200 : 404);
      const events = await dbAdmin
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.eventType, "VoiceThresholdEvent"));
      expect(events).toHaveLength(managing ? 1 : 0);
      if (managing) expect(events[0].tenantId).toBe(admin.tenantId);
    },
  );

  describe("GET /api/integration/tenants/:tenantId/usage-summary", () => {
    it("counts courses that are not archived and AI Mentor lessons", async () => {
      const { admin, apiKey } = await issueKey(true);
      const courseFactory = createCourseFactory(db);
      const [course] = await Promise.all([
        courseFactory.create({ authorId: admin.id }),
        courseFactory.create({ authorId: admin.id }),
        courseFactory.create({ authorId: admin.id, isArchived: true }),
      ]);
      const chapter = await createChapterFactory(db).create({
        courseId: course.id,
        authorId: admin.id,
      });
      const lesson = await createLessonFactory(db).create({
        chapterId: chapter.id,
        type: LESSON_TYPES.AI_MENTOR,
      });
      await createAiMentorLessonFactory(db).create({ lessonId: lesson.id });

      const response = await request(app.getHttpServer())
        .get(`/api/integration/tenants/${admin.tenantId}/usage-summary`)
        .set("X-API-Key", apiKey)
        .expect(200);

      expect(response.body.data).toEqual({ courseCount: 2, aiMentorCount: 1 });
    });

    it("answers for a tenant whose access has ended", async () => {
      const { apiKey } = await issueKey(true);
      const tenant = await arrangeEndedTenant(null);

      const response = await request(app.getHttpServer())
        .get(`/api/integration/tenants/${tenant.id}/usage-summary`)
        .set("X-API-Key", apiKey)
        .expect(200);

      expect(response.body.data).toEqual({ courseCount: 0, aiMentorCount: 0 });
    });

    it("rejects keys of tenants that do not manage other tenants", async () => {
      const { admin, apiKey } = await issueKey(false);

      const response = await request(app.getHttpServer())
        .get(`/api/integration/tenants/${admin.tenantId}/usage-summary`)
        .set("X-API-Key", apiKey)
        .expect(404);

      expect(response.body.message).toBe("superAdminTenants.error.managingTenantRequired");
    });

    it("returns 404 for an unknown tenant", async () => {
      const { apiKey } = await issueKey(true);

      await request(app.getHttpServer())
        .get(`/api/integration/tenants/${randomUUID()}/usage-summary`)
        .set("X-API-Key", apiKey)
        .expect(404);
    });
  });

  describe("accessEndedPageUrl on integration tenants", () => {
    it("stores the page on creation and clears it on update", async () => {
      const { apiKey } = await issueKey(true);

      const created = await request(app.getHttpServer())
        .post("/api/integration/tenants")
        .set("X-API-Key", apiKey)
        .send({
          name: "Trial Company",
          host: uniqueTenantHost(),
          accessEndedPageUrl: ACCESS_ENDED_PAGE_URL,
          adminEmail: `trial-${randomUUID()}@example.com`,
          adminFirstName: "Trial",
          adminLastName: "Admin",
        })
        .expect(201);

      expect(created.body.data.accessEndedPageUrl).toBe(ACCESS_ENDED_PAGE_URL);

      const updated = await request(app.getHttpServer())
        .patch(`/api/integration/tenants/${created.body.data.id}`)
        .set("X-API-Key", apiKey)
        .send({ accessEndedPageUrl: null })
        .expect(200);

      expect(updated.body.data.accessEndedPageUrl).toBeNull();

      const [tenant] = await dbAdmin
        .select({ accessEndedPageUrl: tenants.accessEndedPageUrl })
        .from(tenants)
        .where(eq(tenants.id, created.body.data.id));

      expect(tenant.accessEndedPageUrl).toBeNull();
    });

    it.each(INVALID_ACCESS_ENDED_PAGE_URLS)("rejects $invalidValue", async ({ url }) => {
      const { apiKey } = await issueKey(true);
      const tenant = await createTenantFactory(dbAdmin).create();

      await request(app.getHttpServer())
        .patch(`/api/integration/tenants/${tenant.id}`)
        .set("X-API-Key", apiKey)
        .send({ accessEndedPageUrl: url })
        .expect(400);
    });
  });

  describe("userLimitEnforcedFrom on integration tenants", () => {
    it("stores the moment, reports it and clears it", async () => {
      const { apiKey } = await issueKey(true);
      const tenant = await createTenantFactory(dbAdmin).create();
      const userLimitEnforcedFrom = "2027-03-01T23:00:00.000Z";
      const update = (value: string | null) =>
        request(app.getHttpServer())
          .patch(`/api/integration/tenants/${tenant.id}`)
          .set("X-API-Key", apiKey)
          .send({ userLimitEnforcedFrom: value })
          .expect(200);

      const updated = await update(userLimitEnforcedFrom);
      const listed = await request(app.getHttpServer())
        .get("/api/integration/tenants")
        .set("X-API-Key", apiKey)
        .expect(200);

      expect(updated.body.data.userLimitEnforcedFrom).toBe(userLimitEnforcedFrom);
      expect(listed.body.data).toContainEqual(
        expect.objectContaining({ id: tenant.id, userLimitEnforcedFrom }),
      );
      expect((await update(null)).body.data.userLimitEnforcedFrom).toBeNull();
    });
  });

  describe("GET /api/tenant-access/ended-page", () => {
    it.each(ACCESS_ENDED_PAGE_SCENARIOS)(
      "$behaviour",
      async ({ accessEnd, status, accessEndedPageUrl, expectedUrl }) => {
        const { host } = await createTenantFactory(dbAdmin).create({
          status,
          accessEndsAt: accessEndsAtFor(accessEnd),
          accessEndedPageUrl,
        });

        const response = await request(app.getHttpServer())
          .get("/api/tenant-access/ended-page")
          .query({ tenantOrigin: host })
          .expect(200);

        expect(response.body.data).toEqual({ url: expectedUrl });
      },
    );

    it("keeps the rest of the API blocked for a tenant whose access has ended", async () => {
      const { host } = await arrangeEndedTenant();

      const response = await request(app.getHttpServer())
        .get("/api/settings/global")
        .query({ tenantOrigin: host })
        .expect(403);

      expect(response.body.message).toBe("tenant.error.inactive");
    });
  });
});
