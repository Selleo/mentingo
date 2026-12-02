import { COURSE_STATUSES, LEADERBOARD_VISIBILITY } from "@repo/shared";

export const GLOBAL_SETTING_TOGGLES = [
  {
    endpoint: "/api/settings/admin/unregistered-user-courses-accessibility",
    settingKey: "unregisteredUserCoursesAccessibility",
    initialValue: false,
  },
  {
    endpoint: "/api/settings/admin/modern-course-list",
    settingKey: "modernCourseListEnabled",
    initialValue: true,
  },
  {
    endpoint: "/api/settings/admin/public-course-preview",
    settingKey: "publicCoursePreviewEnabled",
    initialValue: false,
  },
  {
    endpoint: "/api/settings/admin/course-discussions",
    settingKey: "courseDiscussionsEnabled",
    initialValue: false,
  },
  { endpoint: "/api/settings/admin/forum", settingKey: "forumEnabled", initialValue: false },
  {
    endpoint: "/api/settings/admin/live-training",
    settingKey: "liveTrainingEnabled",
    initialValue: false,
  },
  {
    endpoint: "/api/settings/admin/learning-paths-enabled",
    settingKey: "learningPathsEnabled",
    initialValue: true,
  },
  {
    endpoint: "/api/settings/admin/gamification-enabled",
    settingKey: "gamificationEnabled",
    initialValue: false,
  },
  {
    endpoint: "/api/settings/admin/invite-only-registration",
    settingKey: "inviteOnlyRegistration",
    initialValue: false,
  },
] as const;

export const GLOBAL_SETTING_VALUE_UPDATES = [
  {
    description: "the default course currency",
    endpoint: "/api/settings/admin/default-course-currency",
    body: { defaultCourseCurrency: "eur" },
    expectedSettings: { defaultCourseCurrency: "eur" },
  },
  {
    description: "an age limit",
    endpoint: "/api/settings/admin/age-limit",
    body: { ageLimit: 16 },
    expectedSettings: { ageLimit: 16 },
  },
  {
    description: "no age limit",
    endpoint: "/api/settings/admin/age-limit",
    body: { ageLimit: null },
    expectedSettings: { ageLimit: null },
  },
  {
    description: "the live training session limit",
    endpoint: "/api/settings/admin/live-training/max-parallel-sessions",
    body: { liveTrainingMaxParallelSessions: 3 },
    expectedSettings: { liveTrainingMaxParallelSessions: 3 },
  },
  {
    description: "a fractional live training session limit rounded down",
    endpoint: "/api/settings/admin/live-training/max-parallel-sessions",
    body: { liveTrainingMaxParallelSessions: 2.7 },
    expectedSettings: { liveTrainingMaxParallelSessions: 2 },
  },
  {
    description: "the platform colors",
    endpoint: "/api/settings/admin/color-schema",
    body: { primaryColor: "#123456", contrastColor: "#654321" },
    expectedSettings: { primaryColor: "#123456", contrastColor: "#654321" },
  },
] as const;

export const INVALID_GLOBAL_SETTING_UPDATES = [
  {
    reason: "the currency is not supported",
    endpoint: "/api/settings/admin/default-course-currency",
    body: { defaultCourseCurrency: "jpy" },
  },
  {
    reason: "the age limit is not one of the allowed limits",
    endpoint: "/api/settings/admin/age-limit",
    body: { ageLimit: 18 },
  },
  {
    reason: "the live training session limit is below one",
    endpoint: "/api/settings/admin/live-training/max-parallel-sessions",
    body: { liveTrainingMaxParallelSessions: 0 },
  },
  {
    reason: "a color is not a hex color",
    endpoint: "/api/settings/admin/color-schema",
    body: { primaryColor: "123456", contrastColor: "#654321" },
  },
  {
    reason: "the leaderboard visibility is unknown",
    endpoint: "/api/settings/admin/leaderboards",
    body: { leaderboardVisibility: "everyone" },
  },
  {
    reason: "the leaderboard update carries another global setting",
    endpoint: "/api/settings/admin/leaderboards",
    body: { leaderboardsEnabled: true, gamificationEnabled: true },
  },
  {
    reason: "the leaderboard update carries an unknown key",
    endpoint: "/api/settings/admin/leaderboards",
    body: { leaderboardsEnabled: true, foo: "bar" },
  },
] as const;

export const DEFAULT_LEADERBOARD_SETTINGS = {
  leaderboardsEnabled: false,
  leaderboardVisibility: LEADERBOARD_VISIBILITY.CLOSED,
} as const;

export const SETTINGS_IMAGE_ASSETS = [
  {
    settingKey: "platformLogoS3Key",
    storageKey: "platform-logos/logo.png",
    imagePath: "/api/settings/platform-logo/image",
  },
  {
    settingKey: "platformSimpleLogoS3Key",
    storageKey: "platform-simple-logos/simple.svg",
    imagePath: "/api/settings/platform-simple-logo/image",
  },
  {
    settingKey: "loginBackgroundImageS3Key",
    storageKey: "login-backgrounds/login.jpg",
    imagePath: "/api/settings/login-background/image",
  },
  {
    settingKey: "certificateBackgroundImage",
    storageKey: "certificate-backgrounds/certificate.png",
    imagePath: "/api/settings/certificate-background/image",
  },
] as const;

export const BRANDED_TENANT_SETTINGS = {
  companyInformation: { companyName: "Acme Learning", companyShortName: "Acme" },
  primaryColor: "#123456",
  contrastColor: "#fefefe",
  platformSimpleLogoS3Key: "platform-simple-logos/variants/simple.webp",
} as const;

export const BRANDED_TENANT_MANIFEST_NAME = "Acme LMS";

export const UNFEATURABLE_COURSES = [
  { description: "a draft course", courseOverrides: { status: COURSE_STATUSES.DRAFT } },
  {
    description: "an archived published course",
    courseOverrides: { status: COURSE_STATUSES.PUBLISHED, isArchived: true },
  },
] as const;
