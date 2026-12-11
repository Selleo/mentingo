import {
  CALENDAR_SUBSCRIPTION_STATUSES,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES,
  type CalendarSubscriptionErrorCode,
  type CalendarSubscriptionEventTitlePlaceholder,
  type CalendarSubscriptionStatus,
  type CalendarSubscriptionVisibilityScope,
} from "@repo/shared";
import { boolean, index, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { id, tenantId, timestamps, timestampWithTimezone, withTenantIdIndex } from "./utils";

import { calendarEvents, groups, users } from ".";

import type { EncryptedCalendarSecret } from "src/calendar/types/calendar-secret.types";

export const calendarSubscriptions = pgTable(
  "calendar_subscriptions",
  {
    ...id,
    ...timestamps,
    name: text("name").notNull(),
    encryptedFeedUrl: jsonb("encrypted_feed_url").$type<EncryptedCalendarSecret>().notNull(),
    feedHost: text("feed_host").notNull(),
    defaultColor: text("default_color").notNull(),
    isAlwaysVisible: boolean("is_always_visible").notNull().default(false),
    visibilityScope: text("visibility_scope")
      .$type<CalendarSubscriptionVisibilityScope>()
      .notNull()
      .default(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.EVERYONE),
    status: text("status")
      .$type<CalendarSubscriptionStatus>()
      .notNull()
      .default(CALENDAR_SUBSCRIPTION_STATUSES.SYNCING),
    errorCode: text("error_code").$type<CalendarSubscriptionErrorCode | null>(),
    feedContentHash: text("feed_content_hash"),
    lastSyncAttemptAt: timestampWithTimezone({ name: "last_sync_attempt_at" }),
    lastSuccessfulSyncAt: timestampWithTimezone({ name: "last_successful_sync_at" }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    tenantId,
  },
  withTenantIdIndex("calendar_subscriptions"),
);

export const calendarSubscriptionTargets = pgTable(
  "calendar_subscription_targets",
  {
    ...id,
    ...timestamps,
    subscriptionId: uuid("subscription_id")
      .references(() => calendarSubscriptions.id, { onDelete: "cascade" })
      .notNull(),
    groupId: uuid("group_id").references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    tenantId,
  },
  withTenantIdIndex("calendar_subscription_targets", (table) => ({
    subscriptionGroupUniqueIdx: uniqueIndex(
      "calendar_subscription_targets_subscription_group_unique_idx",
    ).on(table.subscriptionId, table.groupId),
    subscriptionUserUniqueIdx: uniqueIndex(
      "calendar_subscription_targets_subscription_user_unique_idx",
    ).on(table.subscriptionId, table.userId),
    groupIdx: index("calendar_subscription_targets_group_idx").on(table.groupId),
    userIdx: index("calendar_subscription_targets_user_idx").on(table.userId),
  })),
);

export const calendarSubscriptionEvents = pgTable(
  "calendar_subscription_events",
  {
    ...id,
    ...timestamps,
    subscriptionId: uuid("subscription_id")
      .references(() => calendarSubscriptions.id, { onDelete: "cascade" })
      .notNull(),
    calendarEventId: uuid("calendar_event_id")
      .references(() => calendarEvents.id, { onDelete: "cascade" })
      .notNull(),
    externalEventId: text("external_event_id").notNull(),
    webLink: text("web_link"),
    titlePlaceholder: text("title_placeholder").$type<CalendarSubscriptionEventTitlePlaceholder>(),
    tenantId,
  },
  withTenantIdIndex("calendar_subscription_events", (table) => ({
    calendarEventUniqueIdx: uniqueIndex(
      "calendar_subscription_events_calendar_event_unique_idx",
    ).on(table.calendarEventId),
    subscriptionEventUniqueIdx: uniqueIndex(
      "calendar_subscription_events_subscription_event_unique_idx",
    ).on(table.tenantId, table.subscriptionId, table.externalEventId),
  })),
);

export const calendarSubscriptionUserPreferences = pgTable(
  "calendar_subscription_user_preferences",
  {
    ...id,
    ...timestamps,
    subscriptionId: uuid("subscription_id")
      .references(() => calendarSubscriptions.id, { onDelete: "cascade" })
      .notNull(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    isVisible: boolean("is_visible").notNull().default(true),
    color: text("color"),
    tenantId,
  },
  withTenantIdIndex("calendar_subscription_user_preferences", (table) => ({
    subscriptionUserUniqueIdx: uniqueIndex(
      "calendar_subscription_user_preferences_subscription_user_unique_idx",
    ).on(table.tenantId, table.subscriptionId, table.userId),
  })),
);
