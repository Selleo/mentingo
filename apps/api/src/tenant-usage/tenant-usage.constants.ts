import { ACTIVITY_LOG_ACTION_TYPES, TENANT_USAGE_FEATURES } from "@repo/shared";

import { CONTENT_MARKETPLACE_ENV } from "src/content-marketplace/content-marketplace.constants";

import type {
  ActivityLogActionType,
  TenantUsageFeature,
  TenantUsagePluginFeature,
} from "@repo/shared";
import type {
  COMPETENCIES_PLUGIN_ENV_NAMES,
  PHISHING_PLUGIN_ENV_NAMES,
} from "src/integration/integration.constants";

/** The stored secret that shows a plugin is connected for an organization. */
export const PLUGIN_CONNECTION_SECRET_NAMES = {
  [TENANT_USAGE_FEATURES.PHISHING_PLUGIN]:
    "PHISHING_API_KEY" satisfies (typeof PHISHING_PLUGIN_ENV_NAMES)[number],
  [TENANT_USAGE_FEATURES.COMPETENCIES_PLUGIN]:
    "COMPETENCIES_API_KEY" satisfies (typeof COMPETENCIES_PLUGIN_ENV_NAMES)[number],
  [TENANT_USAGE_FEATURES.CONTENT_MARKETPLACE_PLUGIN]: CONTENT_MARKETPLACE_ENV.API_KEY,
} as const satisfies Record<TenantUsagePluginFeature, string>;

/** Order in which features are listed in responses. */
export const TENANT_USAGE_FEATURE_ORDER: TenantUsageFeature[] =
  Object.values(TENANT_USAGE_FEATURES);

export const DAYS_PER_WEEK = 7;

export const COUNTED_ACTIVITY_TYPES = [
  ACTIVITY_LOG_ACTION_TYPES.LOGIN,
  ACTIVITY_LOG_ACTION_TYPES.ENROLL_COURSE,
  ACTIVITY_LOG_ACTION_TYPES.START_COURSE,
  ACTIVITY_LOG_ACTION_TYPES.COMPLETE_COURSE,
  ACTIVITY_LOG_ACTION_TYPES.PLAY_SCORM,
  ACTIVITY_LOG_ACTION_TYPES.ENROLL_LEARNING_PATH,
  ACTIVITY_LOG_ACTION_TYPES.START_LEARNING_PATH,
  ACTIVITY_LOG_ACTION_TYPES.COMPLETE_LEARNING_PATH,
] satisfies ActivityLogActionType[];
