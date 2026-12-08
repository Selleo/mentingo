import { Inject, Injectable } from "@nestjs/common";
import {
  ACTIVITY_LOG_ACTION_TYPES,
  ASSISTANT_MESSAGE_ROLES,
  AUTOMATION_STATUSES,
  COURSE_STATUSES,
  DIRECTORY_SYNC_CONNECTION_STATUSES,
  OAUTH_LOGIN_METHODS,
} from "@repo/shared";
import {
  and,
  count,
  countDistinct,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  max,
  sql,
  sum,
} from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB_ADMIN } from "src/storage/db/db.providers";
import {
  activityLogs,
  aiMentorThreads,
  assistantMessages,
  assistantThreads,
  automations,
  contentMarketplaceCourseLineages,
  courses,
  directorySyncConnections,
  integrationApiKeys,
  liveTrainingSessions,
  mcpToolUsageDays,
  secrets,
  tenants,
  users,
} from "src/storage/schema";

import { getActivityLoginMethod, toUtcIsoTimestamp } from "./utils/tenant-usage-sql.utils";

import type {
  TenantActivityCountRow,
  TenantCountRow,
  TenantLabeledCountRow,
  TenantLastActivityRow,
  TenantRecord,
  TenantUsagePeriod,
} from "./tenant-usage.types";
import type { ActivityLogActionType } from "@repo/shared";

@Injectable()
export class TenantUsageRepository {
  constructor(@Inject(DB_ADMIN) private readonly db: DatabasePg) {}

  async findTenants(): Promise<TenantRecord[]> {
    return this.db
      .select({ id: tenants.id, name: tenants.name, host: tenants.host, status: tenants.status })
      .from(tenants);
  }

  async countUsersByTenant(): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: users.tenantId, count: count() })
      .from(users)
      .where(and(eq(users.archived, false), isNull(users.deletedAt)))
      .groupBy(users.tenantId);
  }

  async countActiveUsersByTenant({ since, until }: TenantUsagePeriod): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: activityLogs.tenantId, count: countDistinct(activityLogs.actorId) })
      .from(activityLogs)
      .innerJoin(
        users,
        and(
          eq(users.id, activityLogs.actorId),
          eq(users.tenantId, activityLogs.tenantId),
          eq(users.archived, false),
          isNull(users.deletedAt),
        ),
      )
      .where(and(gte(activityLogs.createdAt, since), lt(activityLogs.createdAt, until)))
      .groupBy(activityLogs.tenantId);
  }

  async countActivitiesByTenantAndAction(
    { since, until }: TenantUsagePeriod,
    actionTypes: ActivityLogActionType[],
  ): Promise<TenantActivityCountRow[]> {
    return this.db
      .select({
        tenantId: activityLogs.tenantId,
        actionType: activityLogs.actionType,
        count: count(),
      })
      .from(activityLogs)
      .where(
        and(
          gte(activityLogs.createdAt, since),
          lt(activityLogs.createdAt, until),
          inArray(activityLogs.actionType, actionTypes),
        ),
      )
      .groupBy(activityLogs.tenantId, activityLogs.actionType);
  }

  async countOAuthLoginsByTenant({ since, until }: TenantUsagePeriod): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: activityLogs.tenantId, count: count() })
      .from(activityLogs)
      .where(
        and(
          gte(activityLogs.createdAt, since),
          lt(activityLogs.createdAt, until),
          eq(activityLogs.actionType, ACTIVITY_LOG_ACTION_TYPES.LOGIN),
          inArray(
            getActivityLoginMethod(activityLogs.metadata),
            Object.values(OAUTH_LOGIN_METHODS),
          ),
        ),
      )
      .groupBy(activityLogs.tenantId);
  }

  async findLastActivityByTenant(): Promise<TenantLastActivityRow[]> {
    return this.db
      .select({
        tenantId: activityLogs.tenantId,
        lastActivityAt: toUtcIsoTimestamp(max(activityLogs.createdAt)),
      })
      .from(activityLogs)
      .groupBy(activityLogs.tenantId);
  }

  async countPublishedCoursesByTenant(): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: courses.tenantId, count: count() })
      .from(courses)
      .where(and(eq(courses.status, COURSE_STATUSES.PUBLISHED), eq(courses.isArchived, false)))
      .groupBy(courses.tenantId);
  }

  async countAiMentorThreadsByTenant({
    since,
    until,
  }: TenantUsagePeriod): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: aiMentorThreads.tenantId, count: count() })
      .from(aiMentorThreads)
      .where(and(gte(aiMentorThreads.createdAt, since), lt(aiMentorThreads.createdAt, until)))
      .groupBy(aiMentorThreads.tenantId);
  }

  /** Counts user-authored assistant messages per conversation source (in-app assistant, Slack bot). */
  async countAssistantUserMessagesByTenantAndSource({
    since,
    until,
  }: TenantUsagePeriod): Promise<TenantLabeledCountRow[]> {
    return this.db
      .select({
        tenantId: assistantMessages.tenantId,
        label: assistantThreads.source,
        count: count(),
      })
      .from(assistantMessages)
      .innerJoin(assistantThreads, eq(assistantThreads.id, assistantMessages.threadId))
      .where(
        and(
          eq(assistantMessages.role, ASSISTANT_MESSAGE_ROLES.USER),
          gte(assistantMessages.createdAt, since),
          lt(assistantMessages.createdAt, until),
        ),
      )
      .groupBy(assistantMessages.tenantId, assistantThreads.source);
  }

  async sumMcpToolCallsByTenant({ since, until }: TenantUsagePeriod): Promise<TenantCountRow[]> {
    return this.db
      .select({
        tenantId: mcpToolUsageDays.tenantId,
        count: sql<number>`coalesce(${sum(mcpToolUsageDays.toolCallCount)}, 0)::integer`,
      })
      .from(mcpToolUsageDays)
      .where(
        and(
          gte(mcpToolUsageDays.usageDate, since.slice(0, 10)),
          lte(mcpToolUsageDays.usageDate, until.slice(0, 10)),
        ),
      )
      .groupBy(mcpToolUsageDays.tenantId);
  }

  async countActiveDirectorySyncConnectionsByTenant(): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: directorySyncConnections.tenantId, count: count() })
      .from(directorySyncConnections)
      .where(eq(directorySyncConnections.status, DIRECTORY_SYNC_CONNECTION_STATUSES.ACTIVE))
      .groupBy(directorySyncConnections.tenantId);
  }

  async countIntegrationKeysUsedByTenant({
    since,
    until,
  }: TenantUsagePeriod): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: integrationApiKeys.tenantId, count: count() })
      .from(integrationApiKeys)
      .where(
        and(
          isNull(integrationApiKeys.revokedAt),
          gte(integrationApiKeys.lastUsedAt, since),
          lt(integrationApiKeys.lastUsedAt, until),
        ),
      )
      .groupBy(integrationApiKeys.tenantId);
  }

  /** Built-in automations are enabled for every tenant by default, so only custom ones count. */
  async countEnabledCustomAutomationsByTenant(): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: automations.tenantId, count: count() })
      .from(automations)
      .where(
        and(
          eq(automations.status, AUTOMATION_STATUSES.ENABLED),
          isNull(automations.deletedAt),
          isNull(automations.builtInKey),
        ),
      )
      .groupBy(automations.tenantId);
  }

  async countLiveTrainingSessionsByTenant({
    since,
    until,
  }: TenantUsagePeriod): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: liveTrainingSessions.tenantId, count: count() })
      .from(liveTrainingSessions)
      .where(
        and(gte(liveTrainingSessions.startedAt, since), lt(liveTrainingSessions.startedAt, until)),
      )
      .groupBy(liveTrainingSessions.tenantId);
  }

  async countMarketplaceCoursesAddedByTenant({
    since,
    until,
  }: TenantUsagePeriod): Promise<TenantCountRow[]> {
    return this.db
      .select({ tenantId: contentMarketplaceCourseLineages.tenantId, count: count() })
      .from(contentMarketplaceCourseLineages)
      .where(
        and(
          gte(contentMarketplaceCourseLineages.createdAt, since),
          lt(contentMarketplaceCourseLineages.createdAt, until),
        ),
      )
      .groupBy(contentMarketplaceCourseLineages.tenantId);
  }

  async countSecretsByTenantAndName(secretNames: string[]): Promise<TenantLabeledCountRow[]> {
    return this.db
      .select({ tenantId: secrets.tenantId, label: secrets.secretName, count: count() })
      .from(secrets)
      .where(inArray(secrets.secretName, secretNames))
      .groupBy(secrets.tenantId, secrets.secretName);
  }
}
