import { faker } from "@faker-js/faker";
import { Factory } from "fishery";

import { OUTBOX_MAX_ATTEMPTS } from "src/outbox/outbox.constants";
import { OUTBOX_STATUSES } from "src/outbox/outbox.types";

import { outboxEvents } from "../../src/storage/schema";

import type { InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type OutboxEventTest = InferSelectModel<typeof outboxEvents>;

class OutboxEventFactory extends Factory<OutboxEventTest> {
  dead() {
    return this.params({ status: OUTBOX_STATUSES.DEAD, attemptCount: OUTBOX_MAX_ATTEMPTS });
  }
}

/** Creates events through the admin connection, so one spec can seed several tenants. */
export const createOutboxEventFactory = (dbAdmin: DatabasePg) =>
  OutboxEventFactory.define(({ onCreate }) => {
    onCreate(async (outboxEvent) => {
      const [inserted] = await dbAdmin.insert(outboxEvents).values(outboxEvent).returning();

      return inserted;
    });

    return {
      id: faker.string.uuid(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      eventType: "NativeArchiveExportedEvent",
      payload: {},
      status: OUTBOX_STATUSES.PENDING,
      attemptCount: 0,
      publishedAt: null,
      lastError: null,
      succeededHandlers: [],
      claimId: null,
      tenantId: faker.string.uuid(),
    };
  });
