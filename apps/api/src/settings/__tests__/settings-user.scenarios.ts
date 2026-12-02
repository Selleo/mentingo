import { DASHBOARD_WIDGET_TYPES, SUPPORTED_LANGUAGES } from "@repo/shared";

export const ADMIN_NOTIFICATION_TOGGLES = [
  {
    endpoint: "/api/settings/admin/new-user-notification",
    settingKey: "adminNewUserNotification",
    initialValue: true,
  },
  {
    endpoint: "/api/settings/admin/finished-course-notification",
    settingKey: "adminFinishedCourseNotification",
    initialValue: false,
  },
  {
    endpoint: "/api/settings/admin/overdue-course-notification",
    settingKey: "adminOverdueCourseNotification",
    initialValue: false,
  },
] as const;

export const INVALID_USER_SETTINGS_UPDATES = [
  { reason: "the language is not a string", body: { language: 12345 } },
  { reason: "the language is not supported", body: { language: "xx" } },
  { reason: "it contains an unknown setting", body: { theme: "dark" } },
] as const;

export const UPDATED_USER_LANGUAGE = SUPPORTED_LANGUAGES.DE;

export const STUDENT_DASHBOARD_CATALOG_TYPES = [
  DASHBOARD_WIDGET_TYPES.AI_MENTOR_PRACTICE,
  DASHBOARD_WIDGET_TYPES.TODO_LIST,
  DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR,
  DASHBOARD_WIDGET_TYPES.CONTINUE_LEARNING,
  DASHBOARD_WIDGET_TYPES.REQUIRED_COURSES,
  DASHBOARD_WIDGET_TYPES.COURSE_COMPLETION,
  DASHBOARD_WIDGET_TYPES.CERTIFICATES,
] as const;

export const DASHBOARD_LAYOUT_SCHEMA_VERSION = 2;
