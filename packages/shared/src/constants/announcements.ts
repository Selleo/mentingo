export const ANNOUNCEMENT_STATUSES = {
  SCHEDULED: "scheduled",
  PUBLISHED: "published",
} as const;

export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[keyof typeof ANNOUNCEMENT_STATUSES];

export const ANNOUNCEMENT_FEEDS = {
  ALL: "all",
  ADMIN_ANNOUNCEMENTS: "admin_announcements",
  SYSTEM: "system",
} as const;

export type AnnouncementFeed = (typeof ANNOUNCEMENT_FEEDS)[keyof typeof ANNOUNCEMENT_FEEDS];

export const ANNOUNCEMENT_SOURCE_TYPES = {
  MANUAL: "manual",
  LIVE_TRAINING: "live_training",
  COURSE_DUE_DATE_REMINDER: "course_due_date_reminder",
  COURSE_CHAT: "course_chat",
  QUIZ_GRADING: "quiz_grading",
  FORUM: "forum",
  VOICE_USAGE: "voice_usage",
  TENANT_USER_CAPACITY: "tenant_user_capacity",
  CONTENT_MARKETPLACE_COURSE_UPDATE: "content_marketplace_course_update",
} as const;

export type AnnouncementSourceType =
  (typeof ANNOUNCEMENT_SOURCE_TYPES)[keyof typeof ANNOUNCEMENT_SOURCE_TYPES];

export const NOTIFICATION_SOCKET_EVENTS = {
  CREATED: "notifications:created",
} as const;

export const ANNOUNCEMENT_EMAIL_TEMPLATES = {
  DEFAULT: "default",
  LIVE_TRAINING_REMINDER: "live_training_reminder",
  LIVE_TRAINING_STARTED: "live_training_started",
  LIVE_TRAINING_ENDED: "live_training_ended",
} as const;

export type AnnouncementEmailTemplate =
  (typeof ANNOUNCEMENT_EMAIL_TEMPLATES)[keyof typeof ANNOUNCEMENT_EMAIL_TEMPLATES];
