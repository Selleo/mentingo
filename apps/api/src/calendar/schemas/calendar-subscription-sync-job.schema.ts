import { Type, type Static } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

import { CALENDAR_SUBSCRIPTION_SYNC_REASONS } from "../types/calendar-subscription.types";

export const calendarSubscriptionSyncJobSchema = Type.Object({
  tenantId: UUIDSchema,
  subscriptionId: UUIDSchema,
  reason: Type.Enum(CALENDAR_SUBSCRIPTION_SYNC_REASONS),
});

export type CalendarSubscriptionSyncJobData = Static<typeof calendarSubscriptionSyncJobSchema>;
