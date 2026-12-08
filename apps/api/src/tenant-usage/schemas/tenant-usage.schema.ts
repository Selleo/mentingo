import { TENANT_STATUSES, TENANT_USAGE_FEATURES, TENANT_USAGE_WINDOWS } from "@repo/shared";
import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

export const tenantUsageWindowSchema = Type.Enum(TENANT_USAGE_WINDOWS);
export const tenantUsageFeatureUsageSchema = Type.Object({
  feature: Type.Enum(TENANT_USAGE_FEATURES),
  usageCount: Type.Integer({ minimum: 0 }),
  isInUse: Type.Boolean(),
  /** False for a plugin the organization has not connected; such features are not offered to it. */
  isAvailable: Type.Boolean(),
});

export const tenantUsageItemSchema = Type.Object({
  tenantId: UUIDSchema,
  name: Type.String(),
  host: Type.String(),
  status: Type.Enum(TENANT_STATUSES),
  lastActivityAt: Type.Union([Type.String(), Type.Null()]),
  totalUsers: Type.Integer({ minimum: 0 }),
  activeUsers: Type.Integer({ minimum: 0 }),
  previousActiveUsers: Type.Integer({ minimum: 0 }),
  activeUserRatio: Type.Integer({ minimum: 0, maximum: 100 }),
  activeUsersTrendPercentage: Type.Union([Type.Integer(), Type.Null()]),
  logins: Type.Integer({ minimum: 0 }),
  averageDailyLogins: Type.Number({ minimum: 0 }),
  averageWeeklyLogins: Type.Number({ minimum: 0 }),
  publishedCourses: Type.Integer({ minimum: 0 }),
  enrollments: Type.Integer({ minimum: 0 }),
  courseStarts: Type.Integer({ minimum: 0 }),
  courseCompletions: Type.Integer({ minimum: 0 }),
  aiMentorSessions: Type.Integer({ minimum: 0 }),
  featuresInUse: Type.Integer({ minimum: 0 }),
  features: Type.Array(tenantUsageFeatureUsageSchema),
});

export const tenantUsageListSchema = Type.Array(tenantUsageItemSchema);

export const tenantUsageSnapshotSchema = Type.Object({
  window: tenantUsageWindowSchema,
  generatedAt: Type.String(),
  tenants: tenantUsageListSchema,
});
