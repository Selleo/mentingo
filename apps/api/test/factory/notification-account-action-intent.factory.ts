import { faker } from "@faker-js/faker";
import { Factory } from "fishery";

import { NOTIFICATION_ACCOUNT_ACTION_KINDS } from "src/automation-execution/automation-execution.constants";
import { notificationAccountActionIntents } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type NotificationAccountActionIntentTest = Omit<
  InferInsertModel<typeof notificationAccountActionIntents>,
  "tenantId"
>;

/** A not-yet-prepared password reset link for `userId`; call `create` inside the tenant's context. */
export const createNotificationAccountActionIntentFactory = (db: DatabasePg) =>
  Factory.define<
    NotificationAccountActionIntentTest,
    Record<string, never>,
    InferSelectModel<typeof notificationAccountActionIntents>
  >(({ onCreate }) => {
    onCreate(async (intent) => {
      const [inserted] = await db
        .insert(notificationAccountActionIntents)
        .values(intent)
        .returning();

      return inserted;
    });

    return {
      id: faker.string.uuid(),
      userId: "",
      kind: NOTIFICATION_ACCOUNT_ACTION_KINDS.RESET_PASSWORD,
      applicationOrigin: "https://academy.example",
      tokenTtlMs: 24 * 60 * 60 * 1000,
    };
  });
