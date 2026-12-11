import type {
  CalendarSubscriptionErrorCode,
  CalendarSubscriptionEventTitlePlaceholder,
  CalendarSubscriptionStatus,
  CalendarSubscriptionVisibilityScope,
} from "@repo/shared";
import type { UUIDType } from "src/common";
import type { calendarSubscriptions } from "src/storage/schema";

export const CALENDAR_SUBSCRIPTION_SYNC_REASONS = {
  CREATED: "created",
  FEED_CHANGED: "feed_changed",
  MANUAL: "manual",
  SCHEDULED: "scheduled",
} as const;

export type CalendarSubscriptionSyncReason =
  (typeof CALENDAR_SUBSCRIPTION_SYNC_REASONS)[keyof typeof CALENDAR_SUBSCRIPTION_SYNC_REASONS];

export type CalendarSubscription = typeof calendarSubscriptions.$inferSelect;

export type CalendarSubscriptionTargets = {
  groupIds: UUIDType[];
  userIds: UUIDType[];
};

export type CalendarSubscriptionInsert = {
  name: string;
  encryptedFeedUrl: CalendarSubscription["encryptedFeedUrl"];
  feedHost: string;
  defaultColor: string;
  isAlwaysVisible: boolean;
  visibilityScope: CalendarSubscriptionVisibilityScope;
  createdByUserId: UUIDType;
};

export type CalendarSubscriptionUpdate = Partial<{
  name: string;
  encryptedFeedUrl: CalendarSubscription["encryptedFeedUrl"];
  feedHost: string;
  defaultColor: string;
  isAlwaysVisible: boolean;
  visibilityScope: CalendarSubscriptionVisibilityScope;
  status: CalendarSubscriptionStatus;
  errorCode: CalendarSubscriptionErrorCode | null;
  feedContentHash: string | null;
  lastSyncAttemptAt: string;
  lastSuccessfulSyncAt: string;
}>;

export type CalendarSubscriptionPreferencesUpdate = {
  isVisible?: boolean;
  color?: string | null;
};

export type CalendarEventTimeRange = {
  start: string;
  end: string;
};

export type MappedSubscribedCalendarEvent = {
  externalEventId: string;
  title: string;
  titlePlaceholder: CalendarSubscriptionEventTitlePlaceholder | null;
  description: string | null;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  timezone: string;
  location: string | null;
  webLink: string | null;
};

export type SubscribedCalendarEventPayload = {
  subscribedCalendar: {
    subscriptionId: UUIDType;
    calendarName: string;
    color: string;
    webLink: string | null;
    titlePlaceholder: CalendarSubscriptionEventTitlePlaceholder | null;
  };
};

export type CalendarSubscriptionSyncCompletion = {
  subscriptionId: UUIDType;
  syncedFeedUrlCiphertext: string;
  feedEvents: MappedSubscribedCalendarEvent[] | null;
  subscriptionUpdate: CalendarSubscriptionUpdate;
};
