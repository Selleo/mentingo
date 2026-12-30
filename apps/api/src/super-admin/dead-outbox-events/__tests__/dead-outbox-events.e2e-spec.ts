import { Logger } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { OutboxRepository } from "src/outbox/outbox.repository";
import { OUTBOX_STATUSES } from "src/outbox/outbox.types";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { outboxEvents, tenants } from "src/storage/schema";

import { createE2ETest } from "../../../../test/create-e2e-test";
import { createOutboxEventFactory } from "../../../../test/factory/outbox-event.factory";
import { createTenantFactory } from "../../../../test/factory/tenant.factory";
import {
  arrangeStudents,
  arrangeTenantAdmin,
  makeTenantManaging,
  resetTenantUserLimit,
} from "../../../../test/helpers/tenant-user-limit";
import { cookieFor, truncateAllTables } from "../../../../test/helpers/test-helpers";

import {
  DEAD_EVENT_TYPE,
  DENIED_ACCESS_CASES,
  ENDPOINTS,
  FAILURE_REASON_CASES,
  PRIVATE_HANDLER_ERROR,
  REPLAY_LIMIT_CASES,
  SUCCEEDED_HANDLER,
} from "./dead-outbox-events.scenarios";

import type {
  SignedInUser,
  TenantUserLimitTestContext,
} from "../../../../test/helpers/tenant-user-limit";
import type { INestApplication } from "@nestjs/common";
import type { UUIDType } from "src/common";

const DEAD_EVENTS_PATH = "/api/super-admin/dead-outbox-events";

describe("Dead outbox events (e2e)", () => {
  let app: INestApplication;
  let context: TenantUserLimitTestContext;
  let otherTenant: { id: UUIDType; name: string };

  const outboxEventFactory = () => createOutboxEventFactory(context.dbAdmin);

  const listDeadEvents = ({ cookie }: SignedInUser) =>
    request(app.getHttpServer()).get(DEAD_EVENTS_PATH).set("Cookie", cookie);

  const replayEvents = ({ cookie }: SignedInUser, eventIds: UUIDType[]) =>
    request(app.getHttpServer())
      .post(`${DEAD_EVENTS_PATH}/replay`)
      .set("Cookie", cookie)
      .send({ eventIds });

  const findOutboxEvent = async (id: UUIDType) => {
    const [outboxEvent] = await context.dbAdmin
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.id, id));

    return outboxEvent;
  };

  const arrangeStudent = async (): Promise<SignedInUser> => {
    const [user] = await arrangeStudents(context, 1);

    return { user, cookie: await cookieFor(user, app) };
  };

  const arrangeManagingAdmin = async () => {
    const admin = await arrangeTenantAdmin(context);
    await makeTenantManaging(context);

    return admin;
  };

  const resetTenant = async () => {
    await context.runAsTenant(context.tenantId, () =>
      truncateAllTables(context.dbAdmin, context.db),
    );
    await resetTenantUserLimit(context);
  };

  beforeAll(async () => {
    const e2eTest = await createE2ETest({ useDbProxy: true });
    app = e2eTest.app;
    context = {
      app,
      db: app.get(DB),
      dbAdmin: app.get(DB_ADMIN),
      tenantId: e2eTest.defaultTenantId,
      runAsTenant: e2eTest.runAsTenant,
    };
    otherTenant = await createTenantFactory(context.dbAdmin).create();
  });

  afterAll(async () => {
    await context.dbAdmin.delete(tenants).where(eq(tenants.id, otherTenant.id));
    await app.close();
  });

  beforeEach(resetTenant);

  afterEach(async () => {
    jest.restoreAllMocks();
    await resetTenant();
  });

  describe("access", () => {
    it.each(DENIED_ACCESS_CASES)("refuses $endpoint to $actor", async ({ endpoint, isAdmin }) => {
      const actor = isAdmin ? await arrangeTenantAdmin(context) : await arrangeStudent();
      if (!isAdmin) await makeTenantManaging(context);
      const { id } = await outboxEventFactory().dead().create({ tenantId: context.tenantId });

      await match(endpoint)
        .with(ENDPOINTS.LIST, () => listDeadEvents(actor).expect(403))
        .with(ENDPOINTS.REPLAY, () => replayEvents(actor, [id]).expect(403))
        .exhaustive();

      expect(await findOutboxEvent(id)).toMatchObject({ status: OUTBOX_STATUSES.DEAD });
    });
  });

  describe("listing", () => {
    it("lists only dead events, from every organization", async () => {
      const admin = await arrangeManagingAdmin();
      const ownEvent = await outboxEventFactory().dead().create({ tenantId: context.tenantId });
      const otherEvent = await outboxEventFactory().dead().create({ tenantId: otherTenant.id });
      await outboxEventFactory().create({ tenantId: context.tenantId });

      const { body } = await listDeadEvents(admin).expect(200);

      expect(body.pagination).toEqual({ totalItems: 2, page: 1, perPage: 20 });
      expect(body.data).toHaveLength(2);
      expect(body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: ownEvent.id, tenantId: context.tenantId }),
          expect.objectContaining({
            id: otherEvent.id,
            tenantId: otherTenant.id,
            tenantName: otherTenant.name,
          }),
        ]),
      );
    });

    it.each(FAILURE_REASON_CASES)(
      "names the reason of $failure without its text",
      async ({ lastError, expectedReason }) => {
        const admin = await arrangeManagingAdmin();
        await outboxEventFactory()
          .dead()
          .create({
            tenantId: context.tenantId,
            eventType: DEAD_EVENT_TYPE,
            payload: { recipient: PRIVATE_HANDLER_ERROR },
            lastError,
          });

        const response = await listDeadEvents(admin).expect(200);

        expect(response.body.data).toEqual([
          {
            id: expect.any(String),
            eventType: DEAD_EVENT_TYPE,
            failureReason: expectedReason,
            tenantId: context.tenantId,
            tenantName: expect.any(String),
            createdAt: expect.any(String),
            diedAt: expect.any(String),
          },
        ]);
        expect(response.text).not.toContain("private-recipient@example.com");
      },
    );
  });

  describe("replaying", () => {
    it("gives a dead event fresh attempts and keeps the handlers that succeeded", async () => {
      const admin = await arrangeManagingAdmin();
      const { id } = await outboxEventFactory()
        .dead()
        .create({ tenantId: otherTenant.id, succeededHandlers: [SUCCEEDED_HANDLER] });

      const { body } = await replayEvents(admin, [id]).expect(200);

      expect(body.data).toEqual({ replayedEventIds: [id] });
      expect(await findOutboxEvent(id)).toMatchObject({
        status: OUTBOX_STATUSES.PENDING,
        attemptCount: 0,
        succeededHandlers: [SUCCEEDED_HANDLER],
      });
    });

    it("skips events that are not dead", async () => {
      const admin = await arrangeManagingAdmin();
      const { id } = await outboxEventFactory().create({
        tenantId: context.tenantId,
        status: OUTBOX_STATUSES.PUBLISHED,
        attemptCount: 3,
      });

      const { body } = await replayEvents(admin, [id]).expect(200);

      expect(body.data).toEqual({ replayedEventIds: [] });
      expect(await findOutboxEvent(id)).toMatchObject({
        status: OUTBOX_STATUSES.PUBLISHED,
        attemptCount: 3,
      });
    });

    it.each(REPLAY_LIMIT_CASES)(
      "answers $expectedStatus to a replay of $eventCount events",
      async ({ eventCount, expectedStatus }) => {
        const admin = await arrangeManagingAdmin();
        const events = await outboxEventFactory()
          .dead()
          .createList(eventCount, { tenantId: context.tenantId, eventType: DEAD_EVENT_TYPE });
        const eventIds = events.map(({ id }) => id);

        await replayEvents(admin, eventIds).expect(expectedStatus);

        const expectedEventStatus =
          expectedStatus === 200 ? OUTBOX_STATUSES.PENDING : OUTBOX_STATUSES.DEAD;
        const storedEvents = await context.dbAdmin
          .select({ status: outboxEvents.status })
          .from(outboxEvents)
          .where(eq(outboxEvents.eventType, DEAD_EVENT_TYPE));
        expect(storedEvents).toEqual(events.map(() => ({ status: expectedEventStatus })));
      },
    );

    it("returns and logs the replayed events when waking the dispatcher fails", async () => {
      const admin = await arrangeManagingAdmin();
      const { id } = await outboxEventFactory().dead().create({ tenantId: context.tenantId });
      jest
        .spyOn(app.get(OutboxRepository), "notifyPending")
        .mockRejectedValue(new Error("connection reset"));
      const log = jest.spyOn(Logger.prototype, "log");

      const { body } = await replayEvents(admin, [id]).expect(200);

      expect(body.data).toEqual({ replayedEventIds: [id] });
      expect(log).toHaveBeenCalledWith(`User ${admin.user.id} replayed outbox events: ${id}`);
      expect(await findOutboxEvent(id)).toMatchObject({ status: OUTBOX_STATUSES.PENDING });
    });
  });
});
