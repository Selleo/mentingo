import {
  ALLOWED_ARTICLES_SETTINGS,
  ALLOWED_NEWS_SETTINGS,
  ALLOWED_QA_SETTINGS,
} from "@repo/shared";

export const HTTP_METHODS = {
  GET: "get",
  POST: "post",
  PUT: "put",
  PATCH: "patch",
  DELETE: "delete",
} as const;

const UNREGISTERED_RESOURCE_ID = "00000000-0000-4000-8000-000000000000";

export const ADMIN_ONLY_SETTINGS_ENDPOINTS = [
  {
    method: HTTP_METHODS.POST,
    path: "/api/settings/voice-usage/requests",
    body: { period: "trial", poolHours: 5 },
  },
  { method: HTTP_METHODS.GET, path: "/api/settings/voice-usage", body: undefined },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/new-user-notification", body: {} },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/finished-course-notification",
    body: {},
  },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/overdue-course-notification", body: {} },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/config-warning-dismissed",
    body: { dismissed: true },
  },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/unregistered-user-courses-accessibility",
    body: {},
  },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/modern-course-list", body: {} },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/public-course-preview", body: {} },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/featured-course",
    body: { featuredCourseId: null },
  },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/course-discussions", body: {} },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/forum", body: {} },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/leaderboards",
    body: { leaderboardsEnabled: true },
  },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/calendar", body: {} },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/live-training", body: {} },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/live-training/max-parallel-sessions",
    body: { liveTrainingMaxParallelSessions: 3 },
  },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/learning-paths-enabled", body: {} },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/gamification-enabled", body: {} },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/color-schema",
    body: { primaryColor: "#123456", contrastColor: "#654321" },
  },
  { method: HTTP_METHODS.GET, path: "/api/settings/admin/registration-form", body: {} },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/registration-form",
    body: { fields: [] },
  },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/default-course-currency",
    body: { defaultCourseCurrency: "eur" },
  },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/invite-only-registration", body: {} },
  {
    method: HTTP_METHODS.PATCH,
    path: `/api/settings/admin/qa/${ALLOWED_QA_SETTINGS.QA_ENABLED}`,
    body: {},
  },
  {
    method: HTTP_METHODS.PATCH,
    path: `/api/settings/admin/news/${ALLOWED_NEWS_SETTINGS.NEWS_ENABLED}`,
    body: {},
  },
  {
    method: HTTP_METHODS.PATCH,
    path: `/api/settings/admin/articles/${ALLOWED_ARTICLES_SETTINGS.ARTICLES_ENABLED}`,
    body: {},
  },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/age-limit", body: { ageLimit: 16 } },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/admin/mfa-enforced-roles",
    body: {},
  },
  {
    method: HTTP_METHODS.PATCH,
    path: "/api/settings/company-information",
    body: { companyName: "Unauthorized Update" },
  },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/platform-logo", body: {} },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/platform-simple-logo", body: {} },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/login-background", body: {} },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/certificate-background", body: {} },
  { method: HTTP_METHODS.PATCH, path: "/api/settings/admin/login-page-files", body: {} },
  {
    method: HTTP_METHODS.DELETE,
    path: `/api/settings/login-page-files/${UNREGISTERED_RESOURCE_ID}`,
    body: {},
  },
] as const;

export const SELF_SETTINGS_ENDPOINTS = [
  { method: HTTP_METHODS.GET, path: "/api/settings", body: {} },
  { method: HTTP_METHODS.PUT, path: "/api/settings", body: { language: "de" } },
  { method: HTTP_METHODS.GET, path: "/api/settings/dashboard", body: {} },
  {
    method: HTTP_METHODS.PUT,
    path: "/api/settings/dashboard",
    body: { expectedRevision: 0, widgets: [] },
  },
  {
    method: HTTP_METHODS.POST,
    path: "/api/settings/dashboard/reset",
    body: { expectedRevision: 0 },
  },
] as const;

export const PUBLIC_SETTINGS_ENDPOINTS = [
  { method: HTTP_METHODS.GET, path: "/api/settings/global" },
  { method: HTTP_METHODS.GET, path: "/api/settings/manifest.webmanifest" },
  { method: HTTP_METHODS.GET, path: "/api/settings/registration-form?language=en" },
  { method: HTTP_METHODS.GET, path: "/api/settings/company-information" },
  { method: HTTP_METHODS.GET, path: "/api/settings/platform-logo" },
  { method: HTTP_METHODS.GET, path: "/api/settings/platform-simple-logo" },
  { method: HTTP_METHODS.GET, path: "/api/settings/login-background" },
  { method: HTTP_METHODS.GET, path: "/api/settings/login-page-files" },
] as const;
