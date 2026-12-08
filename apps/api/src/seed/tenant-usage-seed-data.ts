import { TENANT_USAGE_FEATURES } from "@repo/shared";

export const TENANT_USAGE_SEED_RANDOM_SEED = 4711;

/** The first seeded participant; a tenant that already has it is skipped. */
export const TENANT_USAGE_SEED_MARKER_EMAIL = "user+usage+1@example.com";

/** Covers the longest window (90 days) and the 90 days before it, so every trend has data. */
export const TENANT_USAGE_SEED_HISTORY_DAYS = 180;

/** Activity in the last 30 days follows the profile's recent share; older activity its earlier share. */
export const TENANT_USAGE_SEED_RECENT_DAYS = 30;

export const TENANT_USAGE_SEED_DAYS_PER_MONTH = 30;

/** Feature events (bot messages, SCORM plays, MCP days, …) per active user every 30 days. */
export const TENANT_USAGE_SEED_FEATURE_EVENTS_PER_ACTIVE_USER_PER_MONTH = 3;

export const TENANT_USAGE_SEED_MAX_MCP_TOOL_CALLS_PER_DAY = 12;

/** Share of logins made through single sign-on in organizations that use it. */
export const TENANT_USAGE_SEED_SSO_LOGIN_SHARE = 0.6;

export const TENANT_USAGE_SEED_FEATURES = {
  MCP: TENANT_USAGE_FEATURES.MCP,
  AI_ASSISTANT: TENANT_USAGE_FEATURES.AI_ASSISTANT,
  SLACK_BOT: TENANT_USAGE_FEATURES.SLACK_BOT,
  SSO: TENANT_USAGE_FEATURES.SSO,
  SCORM: TENANT_USAGE_FEATURES.SCORM,
  LEARNING_PATHS: TENANT_USAGE_FEATURES.LEARNING_PATHS,
  INTEGRATION_API: TENANT_USAGE_FEATURES.INTEGRATION_API,
} as const;

export type TenantUsageSeedFeature =
  (typeof TENANT_USAGE_SEED_FEATURES)[keyof typeof TENANT_USAGE_SEED_FEATURES];

export const TENANT_USAGE_SEED_PROFILES = {
  THRIVING: "thriving",
  GROWING: "growing",
  DECLINING: "declining",
  DORMANT: "dormant",
} as const;

export type TenantUsageSeedProfile =
  (typeof TENANT_USAGE_SEED_PROFILES)[keyof typeof TENANT_USAGE_SEED_PROFILES];

export type TenantUsageSeedProfileSettings = {
  participantCount: number;
  /** Share of participants active in the last 30 days. */
  recentActiveShare: number;
  /** Share of participants active before that. */
  earlierActiveShare: number;
  weeklyLoginsPerActiveUser: number;
  monthlyCourseStartsPerActiveUser: number;
  monthlyCourseCompletionsPerActiveUser: number;
  features: TenantUsageSeedFeature[];
};

export const TENANT_USAGE_SEED_PROFILE_SETTINGS: Record<
  TenantUsageSeedProfile,
  TenantUsageSeedProfileSettings
> = {
  [TENANT_USAGE_SEED_PROFILES.THRIVING]: {
    participantCount: 24,
    recentActiveShare: 0.85,
    earlierActiveShare: 0.75,
    weeklyLoginsPerActiveUser: 4,
    monthlyCourseStartsPerActiveUser: 2,
    monthlyCourseCompletionsPerActiveUser: 1,
    features: Object.values(TENANT_USAGE_SEED_FEATURES),
  },
  [TENANT_USAGE_SEED_PROFILES.GROWING]: {
    participantCount: 16,
    recentActiveShare: 0.6,
    earlierActiveShare: 0.25,
    weeklyLoginsPerActiveUser: 2,
    monthlyCourseStartsPerActiveUser: 1,
    monthlyCourseCompletionsPerActiveUser: 0.5,
    features: [
      TENANT_USAGE_SEED_FEATURES.AI_ASSISTANT,
      TENANT_USAGE_SEED_FEATURES.MCP,
      TENANT_USAGE_SEED_FEATURES.SSO,
    ],
  },
  [TENANT_USAGE_SEED_PROFILES.DECLINING]: {
    participantCount: 18,
    recentActiveShare: 0.5,
    earlierActiveShare: 0.75,
    weeklyLoginsPerActiveUser: 1.5,
    monthlyCourseStartsPerActiveUser: 0.7,
    monthlyCourseCompletionsPerActiveUser: 0.2,
    features: [TENANT_USAGE_SEED_FEATURES.SCORM],
  },
  [TENANT_USAGE_SEED_PROFILES.DORMANT]: {
    participantCount: 12,
    recentActiveShare: 0.08,
    earlierActiveShare: 0.25,
    weeklyLoginsPerActiveUser: 0.5,
    monthlyCourseStartsPerActiveUser: 0,
    monthlyCourseCompletionsPerActiveUser: 0,
    features: [],
  },
};

/** Profiles given to the tenants from `pnpm db:seed`, in the order of DEV_TENANT_ORIGINS. */
export const SEEDED_TENANT_USAGE_PROFILES = [
  TENANT_USAGE_SEED_PROFILES.THRIVING,
  TENANT_USAGE_SEED_PROFILES.DECLINING,
  TENANT_USAGE_SEED_PROFILES.DORMANT,
];

/** Extra organizations that exist only to fill the usage list; nobody signs in to them. */
export const TENANT_USAGE_DEMO_ORGANIZATIONS = [
  {
    name: "Usage demo – growing",
    host: "https://usage-growing.lms.localhost",
    profile: TENANT_USAGE_SEED_PROFILES.GROWING,
  },
  {
    name: "Usage demo – thriving",
    host: "https://usage-thriving.lms.localhost",
    profile: TENANT_USAGE_SEED_PROFILES.THRIVING,
  },
];
