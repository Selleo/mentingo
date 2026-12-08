import {
  ACTIVITY_LOG_ACTION_TYPES,
  AI_CONVERSATION_SOURCES,
  OAUTH_LOGIN_METHODS,
  EMAIL_LOGIN_METHODS,
  TENANT_USAGE_FEATURES,
  TENANT_USAGE_WINDOWS,
} from "@repo/shared";

export const USAGE_ACTORS = {
  FIRST: "first",
  SECOND: "second",
  ARCHIVED: "archived",
} as const;

/**
 * Activity of an organization with two current users and one archived user.
 * The 7-day window sees the first user, the 7–14-day window before it sees the second;
 * the 30-day window sees both, and the 30–60-day window before it sees only the first.
 */
export const ORGANIZATION_ACTIVITY = [
  { actor: USAGE_ACTORS.FIRST, actionType: ACTIVITY_LOG_ACTION_TYPES.LOGIN, daysAgo: 2 },
  { actor: USAGE_ACTORS.FIRST, actionType: ACTIVITY_LOG_ACTION_TYPES.COMPLETE_COURSE, daysAgo: 3 },
  { actor: USAGE_ACTORS.SECOND, actionType: ACTIVITY_LOG_ACTION_TYPES.START_COURSE, daysAgo: 10 },
  { actor: USAGE_ACTORS.SECOND, actionType: ACTIVITY_LOG_ACTION_TYPES.ENROLL_COURSE, daysAgo: 10 },
  { actor: USAGE_ACTORS.SECOND, actionType: ACTIVITY_LOG_ACTION_TYPES.LOGIN, daysAgo: 20 },
  { actor: USAGE_ACTORS.ARCHIVED, actionType: ACTIVITY_LOG_ACTION_TYPES.LOGIN, daysAgo: 1 },
  { actor: USAGE_ACTORS.FIRST, actionType: ACTIVITY_LOG_ACTION_TYPES.LOGIN, daysAgo: 40 },
];

export const WINDOW_METRIC_SCENARIOS = [
  {
    window: TENANT_USAGE_WINDOWS.LAST_7_DAYS,
    expectedMetrics: {
      totalUsers: 2,
      activeUsers: 1,
      previousActiveUsers: 1,
      activeUserRatio: 50,
      activeUsersTrendPercentage: 0,
      logins: 2,
      enrollments: 0,
      courseStarts: 0,
      courseCompletions: 1,
    },
  },
  {
    window: TENANT_USAGE_WINDOWS.LAST_30_DAYS,
    expectedMetrics: {
      totalUsers: 2,
      activeUsers: 2,
      previousActiveUsers: 1,
      activeUserRatio: 100,
      activeUsersTrendPercentage: 100,
      logins: 3,
      enrollments: 1,
      courseStarts: 1,
      courseCompletions: 1,
    },
  },
];

export const FEATURE_USAGE_KINDS = {
  MCP_TOOL_CALLS: "mcpToolCalls",
  ASSISTANT_MESSAGES: "assistantMessages",
  LOGIN: "login",
  ACTIVITY: "activity",
  PLUGIN_SECRET: "pluginSecret",
  MARKETPLACE_COURSES: "marketplaceCourses",
} as const;

export const FEATURE_USAGE_SCENARIOS = [
  {
    behaviour: "counts MCP tool calls",
    usage: { kind: FEATURE_USAGE_KINDS.MCP_TOOL_CALLS, toolCallCount: 5 },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.MCP,
      usageCount: 5,
      isInUse: true,
      isAvailable: true,
    },
  },
  {
    behaviour: "counts Slack bot messages written by users",
    usage: {
      kind: FEATURE_USAGE_KINDS.ASSISTANT_MESSAGES,
      source: AI_CONVERSATION_SOURCES.SLACK,
      fromUser: 2,
      fromAssistant: 1,
    },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.SLACK_BOT,
      usageCount: 2,
      isInUse: true,
      isAvailable: true,
    },
  },
  {
    behaviour: "counts in-app assistant messages apart from bots",
    usage: {
      kind: FEATURE_USAGE_KINDS.ASSISTANT_MESSAGES,
      source: AI_CONVERSATION_SOURCES.MENTINGO,
      fromUser: 1,
      fromAssistant: 1,
    },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.AI_ASSISTANT,
      usageCount: 1,
      isInUse: true,
      isAvailable: true,
    },
  },
  {
    behaviour: "counts single sign-on logins",
    usage: { kind: FEATURE_USAGE_KINDS.LOGIN, method: OAUTH_LOGIN_METHODS.GOOGLE },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.SSO,
      usageCount: 1,
      isInUse: true,
      isAvailable: true,
    },
  },
  {
    behaviour: "does not count password logins as single sign-on",
    usage: { kind: FEATURE_USAGE_KINDS.LOGIN, method: EMAIL_LOGIN_METHODS.PASSWORD },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.SSO,
      usageCount: 0,
      isInUse: false,
      isAvailable: true,
    },
  },
  {
    behaviour: "counts SCORM plays",
    usage: {
      kind: FEATURE_USAGE_KINDS.ACTIVITY,
      actionType: ACTIVITY_LOG_ACTION_TYPES.PLAY_SCORM,
      daysAgo: 1,
    },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.SCORM,
      usageCount: 1,
      isInUse: true,
      isAvailable: true,
    },
  },
  {
    behaviour: "counts learning path activity",
    usage: {
      kind: FEATURE_USAGE_KINDS.ACTIVITY,
      actionType: ACTIVITY_LOG_ACTION_TYPES.START_LEARNING_PATH,
      daysAgo: 1,
    },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.LEARNING_PATHS,
      usageCount: 1,
      isInUse: true,
      isAvailable: true,
    },
  },
  {
    behaviour: "ignores feature activity older than the window",
    usage: {
      kind: FEATURE_USAGE_KINDS.ACTIVITY,
      actionType: ACTIVITY_LOG_ACTION_TYPES.PLAY_SCORM,
      daysAgo: 40,
    },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.SCORM,
      usageCount: 0,
      isInUse: false,
      isAvailable: true,
    },
  },
  {
    behaviour: "marks a connected phishing plugin as used",
    usage: { kind: FEATURE_USAGE_KINDS.PLUGIN_SECRET, secretName: "PHISHING_API_KEY" },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.PHISHING_PLUGIN,
      usageCount: 1,
      isInUse: true,
      isAvailable: true,
    },
  },
  {
    behaviour: "leaves out plugins the organization has not connected",
    usage: { kind: FEATURE_USAGE_KINDS.PLUGIN_SECRET, secretName: "PHISHING_API_KEY" },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.COMPETENCIES_PLUGIN,
      usageCount: 0,
      isInUse: false,
      isAvailable: false,
    },
  },
  {
    behaviour: "counts courses added from a connected content marketplace",
    usage: { kind: FEATURE_USAGE_KINDS.MARKETPLACE_COURSES, courseCount: 2 },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.CONTENT_MARKETPLACE_PLUGIN,
      usageCount: 2,
      isInUse: true,
      isAvailable: true,
    },
  },
  {
    behaviour: "shows a connected content marketplace without new courses as unused",
    usage: { kind: FEATURE_USAGE_KINDS.PLUGIN_SECRET, secretName: "CONTENT_MARKETPLACE_API_KEY" },
    expectedFeature: {
      feature: TENANT_USAGE_FEATURES.CONTENT_MARKETPLACE_PLUGIN,
      usageCount: 0,
      isInUse: false,
      isAvailable: true,
    },
  },
];
