import type {
  tenantUsageFeatureUsageSchema,
  tenantUsageItemSchema,
  tenantUsageSnapshotSchema,
} from "./schemas/tenant-usage.schema";
import type { ActivityLogActionType, TenantStatus } from "@repo/shared";
import type { Static } from "@sinclair/typebox";

export type TenantUsageItem = Static<typeof tenantUsageItemSchema>;
export type TenantUsageFeatureUsage = Static<typeof tenantUsageFeatureUsageSchema>;
export type TenantUsageSnapshot = Static<typeof tenantUsageSnapshotSchema>;

export type TenantUsagePeriod = {
  since: string;
  until: string;
};

export type TenantUsagePeriods = {
  current: TenantUsagePeriod;
  previous: TenantUsagePeriod;
  days: number;
};

export type TenantRecord = {
  id: string;
  name: string;
  host: string;
  status: TenantStatus;
};

export type TenantCountRow = {
  tenantId: string;
  count: number;
};

export type TenantActivityCountRow = TenantCountRow & {
  actionType: ActivityLogActionType;
};

export type TenantLabeledCountRow = TenantCountRow & {
  label: string;
};

export type TenantLastActivityRow = {
  tenantId: string;
  lastActivityAt: string | null;
};

export type CountLookup = (tenantId: string) => number;
export type LabeledCountLookup = (tenantId: string, label: string) => number;

export type TenantUsageSources = {
  totalUsers: CountLookup;
  activeUsers: CountLookup;
  previousActiveUsers: CountLookup;
  activities: LabeledCountLookup;
  oauthLogins: CountLookup;
  lastActivityAt: (tenantId: string) => string | null;
  publishedCourses: CountLookup;
  aiMentorThreads: CountLookup;
  assistantMessages: LabeledCountLookup;
  mcpToolCalls: CountLookup;
  directorySyncConnections: CountLookup;
  integrationKeysUsed: CountLookup;
  enabledAutomations: CountLookup;
  liveTrainingSessions: CountLookup;
  pluginSecrets: LabeledCountLookup;
  marketplaceCoursesAdded: CountLookup;
};
