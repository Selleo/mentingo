import { faker } from "@faker-js/faker";
import { ACTIVITY_LOG_ACTION_TYPES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { Factory } from "fishery";

import { activityLogs } from "src/storage/schema";
import { settingsToJSONBuildObject } from "src/utils/settings-to-json-build-object";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type ActivityLogTest = Omit<InferInsertModel<typeof activityLogs>, "tenantId">;

const DAY_IN_MS = 24 * 60 * 60 * 1000;

class ActivityLogFactory extends Factory<
  ActivityLogTest,
  Record<string, never>,
  InferSelectModel<typeof activityLogs>
> {
  /** Records the activity as performed by the given user. */
  byActor(actor: { id: string; email: string }) {
    return this.params({ actorId: actor.id, actorEmail: actor.email });
  }

  occurredDaysAgo(days: number) {
    return this.params({ createdAt: new Date(Date.now() - days * DAY_IN_MS).toISOString() });
  }

  /** A login, optionally with the method (password, google, …) stored in the log context. */
  login(method?: string) {
    return this.params({
      actionType: ACTIVITY_LOG_ACTION_TYPES.LOGIN,
      metadata: {
        operation: ACTIVITY_LOG_ACTION_TYPES.LOGIN,
        context: method ? { method } : null,
      },
    });
  }
}

/** Inserts activity logs with metadata stored as the activity log service stores it; call `create` inside the tenant's context. */
export const createActivityLogFactory = (db: DatabasePg) =>
  ActivityLogFactory.define(({ onCreate, params }) => {
    onCreate(async (activityLog) => {
      const [inserted] = await db
        .insert(activityLogs)
        .values({ ...activityLog, metadata: settingsToJSONBuildObject(activityLog.metadata) })
        .returning();

      return inserted;
    });

    const actionType = params.actionType ?? ACTIVITY_LOG_ACTION_TYPES.UPDATE;

    return {
      id: faker.string.uuid(),
      actorId: faker.string.uuid(),
      actorEmail: faker.internet.email().toLowerCase(),
      actorRole: SYSTEM_ROLE_SLUGS.STUDENT,
      actionType,
      metadata: { operation: actionType },
      createdAt: new Date().toISOString(),
    };
  });
