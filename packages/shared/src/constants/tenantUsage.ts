export const TENANT_USAGE_WINDOWS = {
  LAST_7_DAYS: "7d",
  LAST_14_DAYS: "14d",
  LAST_30_DAYS: "30d",
  LAST_90_DAYS: "90d",
} as const;

export type TenantUsageWindow = (typeof TENANT_USAGE_WINDOWS)[keyof typeof TENANT_USAGE_WINDOWS];

export const TENANT_USAGE_WINDOW_DAYS = {
  [TENANT_USAGE_WINDOWS.LAST_7_DAYS]: 7,
  [TENANT_USAGE_WINDOWS.LAST_14_DAYS]: 14,
  [TENANT_USAGE_WINDOWS.LAST_30_DAYS]: 30,
  [TENANT_USAGE_WINDOWS.LAST_90_DAYS]: 90,
} as const satisfies Record<TenantUsageWindow, number>;

export const DEFAULT_TENANT_USAGE_WINDOW = TENANT_USAGE_WINDOWS.LAST_30_DAYS;

export const TENANT_USAGE_FEATURES = {
  AI_MENTOR: "ai_mentor",
  AI_ASSISTANT: "ai_assistant",
  MCP: "mcp",
  SLACK_BOT: "slack_bot",
  SSO: "sso",
  DIRECTORY_SYNC: "directory_sync",
  INTEGRATION_API: "integration_api",
  AUTOMATIONS: "automations",
  SCORM: "scorm",
  LIVE_TRAINING: "live_training",
  LEARNING_PATHS: "learning_paths",
  PHISHING_PLUGIN: "phishing_plugin",
  COMPETENCIES_PLUGIN: "competencies_plugin",
  CONTENT_MARKETPLACE_PLUGIN: "content_marketplace_plugin",
} as const;

export type TenantUsageFeature = (typeof TENANT_USAGE_FEATURES)[keyof typeof TENANT_USAGE_FEATURES];

/** Paid plugins; an organization only has them once they are connected. */
export const TENANT_USAGE_PLUGIN_FEATURES = [
  TENANT_USAGE_FEATURES.PHISHING_PLUGIN,
  TENANT_USAGE_FEATURES.COMPETENCIES_PLUGIN,
  TENANT_USAGE_FEATURES.CONTENT_MARKETPLACE_PLUGIN,
] as const satisfies TenantUsageFeature[];

export type TenantUsagePluginFeature = (typeof TENANT_USAGE_PLUGIN_FEATURES)[number];
