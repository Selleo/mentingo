export const CALENDAR_EVENT_SOURCE_TYPES = {
  LIVE_TRAINING: "live_training",
  COURSE_DUE_DATE: "course_due_date",
  MICROSOFT_OUTLOOK: "microsoft_outlook",
  GOOGLE_CALENDAR: "google_calendar",
  SUBSCRIBED_CALENDAR: "subscribed_calendar",
} as const;

export const CALENDAR_PROVIDERS = {
  MICROSOFT: "microsoft",
  GOOGLE: "google",
} as const;

export const MICROSOFT_CALENDAR_OAUTH_RESULTS = {
  CONNECTED: "connected",
  REPLACEMENT_REQUIRED: "replacement_required",
  AUTHORIZATION_FAILED: "authorization_failed",
  ADMIN_APPROVAL_REQUIRED: "admin_approval_required",
} as const;

export const GOOGLE_CALENDAR_OAUTH_RESULTS = {
  CONNECTED: "connected",
  REPLACEMENT_REQUIRED: "replacement_required",
  AUTHORIZATION_FAILED: "authorization_failed",
  PERMISSIONS_MISSING: "permissions_missing",
} as const;

export type GoogleCalendarOAuthResult =
  (typeof GOOGLE_CALENDAR_OAUTH_RESULTS)[keyof typeof GOOGLE_CALENDAR_OAUTH_RESULTS];

export type CalendarProvider = (typeof CALENDAR_PROVIDERS)[keyof typeof CALENDAR_PROVIDERS];

export type CalendarEventSourceType =
  (typeof CALENDAR_EVENT_SOURCE_TYPES)[keyof typeof CALENDAR_EVENT_SOURCE_TYPES];

export const CALENDAR_EVENT_SOURCE_ROLES = {
  ADMIN: "admin",
  AUTHOR: "author",
  TRAINER: "trainer",
  OBSERVER: "observer",
} as const;

export type CalendarEventSourceRole =
  (typeof CALENDAR_EVENT_SOURCE_ROLES)[keyof typeof CALENDAR_EVENT_SOURCE_ROLES];

export const CALENDAR_CONNECTION_STATUSES = {
  SYNCING: "syncing",
  CONNECTED: "connected",
  ERROR: "error",
  RECONNECT_REQUIRED: "reconnect_required",
} as const;

export const CALENDAR_OUTBOUND_STATUSES = {
  DISABLED: "disabled",
  QUEUED: "queued",
  SYNCING: "syncing",
  CONNECTED: "connected",
  ERROR: "error",
} as const;

export type CalendarConnectionStatus =
  (typeof CALENDAR_CONNECTION_STATUSES)[keyof typeof CALENDAR_CONNECTION_STATUSES];

export type CalendarOutboundStatus =
  (typeof CALENDAR_OUTBOUND_STATUSES)[keyof typeof CALENDAR_OUTBOUND_STATUSES];

export const CALENDAR_CONNECTION_PUBLIC_STATUSES = {
  DISCONNECTED: "disconnected",
  ...CALENDAR_CONNECTION_STATUSES,
} as const;

export type CalendarConnectionPublicStatus =
  (typeof CALENDAR_CONNECTION_PUBLIC_STATUSES)[keyof typeof CALENDAR_CONNECTION_PUBLIC_STATUSES];

export const MICROSOFT_CALENDAR_CONNECTION_STATUSES = CALENDAR_CONNECTION_STATUSES;

export const MICROSOFT_CALENDAR_OUTBOUND_STATUSES = CALENDAR_OUTBOUND_STATUSES;

export type MicrosoftCalendarConnectionStatus = CalendarConnectionStatus;

export type MicrosoftCalendarOutboundStatus = CalendarOutboundStatus;

export const MICROSOFT_CALENDAR_PUBLIC_STATUSES = CALENDAR_CONNECTION_PUBLIC_STATUSES;

export type MicrosoftCalendarPublicStatus = CalendarConnectionPublicStatus;

export const OUTLOOK_EVENT_AVAILABILITIES = {
  FREE: "free",
  TENTATIVE: "tentative",
  BUSY: "busy",
  OUT_OF_OFFICE: "out_of_office",
  WORKING_ELSEWHERE: "working_elsewhere",
} as const;

export type OutlookEventAvailability =
  (typeof OUTLOOK_EVENT_AVAILABILITIES)[keyof typeof OUTLOOK_EVENT_AVAILABILITIES];

export const OUTLOOK_EVENT_SENSITIVITIES = {
  NORMAL: "normal",
  PERSONAL: "personal",
  PRIVATE: "private",
  CONFIDENTIAL: "confidential",
} as const;

export type OutlookEventSensitivity =
  (typeof OUTLOOK_EVENT_SENSITIVITIES)[keyof typeof OUTLOOK_EVENT_SENSITIVITIES];

export const CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES = {
  EVERYONE: "everyone",
  GROUPS: "groups",
  USERS: "users",
} as const;

export type CalendarSubscriptionVisibilityScope =
  (typeof CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES)[keyof typeof CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES];

export const CALENDAR_SUBSCRIPTION_STATUSES = {
  SYNCING: "syncing",
  SYNCED: "synced",
  ERROR: "error",
} as const;

export type CalendarSubscriptionStatus =
  (typeof CALENDAR_SUBSCRIPTION_STATUSES)[keyof typeof CALENDAR_SUBSCRIPTION_STATUSES];

export const CALENDAR_SUBSCRIPTION_ERROR_CODES = {
  FEED_UNREACHABLE: "feed_unreachable",
  FEED_ACCESS_DENIED: "feed_access_denied",
  FEED_INVALID: "feed_invalid",
  FEED_TOO_LARGE: "feed_too_large",
  SYNC_FAILED: "sync_failed",
} as const;

export type CalendarSubscriptionErrorCode =
  (typeof CALENDAR_SUBSCRIPTION_ERROR_CODES)[keyof typeof CALENDAR_SUBSCRIPTION_ERROR_CODES];

export const CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS = {
  PRIVATE: "private",
  UNTITLED: "untitled",
} as const;

export type CalendarSubscriptionEventTitlePlaceholder =
  (typeof CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS)[keyof typeof CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS];

export const CALENDAR_SUBSCRIPTION_COLOR_PATTERN = "^#[0-9a-fA-F]{6}$";

export const CALENDAR_SUBSCRIPTION_DEFAULT_COLOR = "#039BE5";

export const CALENDAR_SUBSCRIPTION_COLORS = [
  "#D50000",
  "#E67C73",
  "#F4511E",
  "#F6BF26",
  "#33B679",
  "#0B8043",
  "#039BE5",
  "#3F51B5",
  "#7986CB",
  "#8E24AA",
  "#616161",
] as const;
