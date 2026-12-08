import { Injectable } from "@nestjs/common";
import {
  ACTIVITY_LOG_ACTION_TYPES,
  AI_CONVERSATION_SOURCES,
  TENANT_USAGE_FEATURES,
  TENANT_USAGE_PLUGIN_FEATURES,
} from "@repo/shared";
import { match, P } from "ts-pattern";

import {
  COUNTED_ACTIVITY_TYPES,
  DAYS_PER_WEEK,
  PLUGIN_CONNECTION_SECRET_NAMES,
  TENANT_USAGE_FEATURE_ORDER,
} from "./tenant-usage.constants";
import { TenantUsageRepository } from "./tenant-usage.repository";
import { divideOrZero } from "./utils/ratio.utils";
import { buildTenantUsagePeriods } from "./utils/tenant-usage-period.utils";

import type {
  CountLookup,
  LabeledCountLookup,
  TenantCountRow,
  TenantLabeledCountRow,
  TenantRecord,
  TenantUsageItem,
  TenantUsageSnapshot,
  TenantUsageSources,
} from "./tenant-usage.types";
import type {
  ActivityLogActionType,
  TenantUsageFeature,
  TenantUsagePluginFeature,
  TenantUsageWindow,
} from "@repo/shared";

@Injectable()
export class TenantUsageService {
  constructor(private readonly tenantUsageRepository: TenantUsageRepository) {}

  /** Usage of every tenant for integrations such as Mission Control. */
  async getTenantUsageSnapshot(window: TenantUsageWindow): Promise<TenantUsageSnapshot> {
    return {
      window,
      generatedAt: new Date().toISOString(),
      tenants: await this.collectTenantUsage(window),
    };
  }

  private async collectTenantUsage(window: TenantUsageWindow): Promise<TenantUsageItem[]> {
    const periods = buildTenantUsagePeriods(window, new Date());

    const [
      tenantRecords,
      totalUsers,
      activeUsers,
      previousActiveUsers,
      activities,
      oauthLogins,
      lastActivities,
      publishedCourses,
      aiMentorThreads,
      assistantMessages,
      mcpToolCalls,
      directorySyncConnections,
      integrationKeysUsed,
      enabledAutomations,
      liveTrainingSessions,
      pluginSecrets,
      marketplaceCoursesAdded,
    ] = await Promise.all([
      this.tenantUsageRepository.findTenants(),
      this.tenantUsageRepository.countUsersByTenant(),
      this.tenantUsageRepository.countActiveUsersByTenant(periods.current),
      this.tenantUsageRepository.countActiveUsersByTenant(periods.previous),
      this.tenantUsageRepository.countActivitiesByTenantAndAction(
        periods.current,
        COUNTED_ACTIVITY_TYPES,
      ),
      this.tenantUsageRepository.countOAuthLoginsByTenant(periods.current),
      this.tenantUsageRepository.findLastActivityByTenant(),
      this.tenantUsageRepository.countPublishedCoursesByTenant(),
      this.tenantUsageRepository.countAiMentorThreadsByTenant(periods.current),
      this.tenantUsageRepository.countAssistantUserMessagesByTenantAndSource(periods.current),
      this.tenantUsageRepository.sumMcpToolCallsByTenant(periods.current),
      this.tenantUsageRepository.countActiveDirectorySyncConnectionsByTenant(),
      this.tenantUsageRepository.countIntegrationKeysUsedByTenant(periods.current),
      this.tenantUsageRepository.countEnabledCustomAutomationsByTenant(),
      this.tenantUsageRepository.countLiveTrainingSessionsByTenant(periods.current),
      this.tenantUsageRepository.countSecretsByTenantAndName(
        Object.values(PLUGIN_CONNECTION_SECRET_NAMES),
      ),
      this.tenantUsageRepository.countMarketplaceCoursesAddedByTenant(periods.current),
    ]);

    const lastActivityByTenant = new Map(
      lastActivities.map(({ tenantId, lastActivityAt }) => [tenantId, lastActivityAt]),
    );
    const sources: TenantUsageSources = {
      totalUsers: this.toCountLookup(totalUsers),
      activeUsers: this.toCountLookup(activeUsers),
      previousActiveUsers: this.toCountLookup(previousActiveUsers),
      activities: this.toLabeledCountLookup(
        activities.map(
          ({ actionType, ...row }): TenantLabeledCountRow => ({
            ...row,
            label: actionType,
          }),
        ),
      ),
      oauthLogins: this.toCountLookup(oauthLogins),
      lastActivityAt: (tenantId) => lastActivityByTenant.get(tenantId) ?? null,
      publishedCourses: this.toCountLookup(publishedCourses),
      aiMentorThreads: this.toCountLookup(aiMentorThreads),
      assistantMessages: this.toLabeledCountLookup(assistantMessages),
      mcpToolCalls: this.toCountLookup(mcpToolCalls),
      directorySyncConnections: this.toCountLookup(directorySyncConnections),
      integrationKeysUsed: this.toCountLookup(integrationKeysUsed),
      enabledAutomations: this.toCountLookup(enabledAutomations),
      liveTrainingSessions: this.toCountLookup(liveTrainingSessions),
      pluginSecrets: this.toLabeledCountLookup(pluginSecrets),
      marketplaceCoursesAdded: this.toCountLookup(marketplaceCoursesAdded),
    };

    return tenantRecords.map((tenant) => this.buildTenantUsageItem(tenant, sources, periods.days));
  }

  private buildTenantUsageItem(
    tenant: TenantRecord,
    sources: TenantUsageSources,
    windowDays: number,
  ): TenantUsageItem {
    const tenantId = tenant.id;
    const activityCount = (actionType: ActivityLogActionType) =>
      sources.activities(tenantId, actionType);

    const totalUsers = sources.totalUsers(tenantId);
    const activeUsers = sources.activeUsers(tenantId);
    const previousActiveUsers = sources.previousActiveUsers(tenantId);
    const logins = activityCount(ACTIVITY_LOG_ACTION_TYPES.LOGIN);
    const courseStarts = activityCount(ACTIVITY_LOG_ACTION_TYPES.START_COURSE);
    const courseCompletions = activityCount(ACTIVITY_LOG_ACTION_TYPES.COMPLETE_COURSE);
    const aiMentorSessions = sources.aiMentorThreads(tenantId);

    const features = this.buildFeatureUsage(tenantId, sources);
    const featuresInUse = features.filter(({ isInUse }) => isInUse).length;

    return {
      tenantId,
      name: tenant.name,
      host: tenant.host,
      status: tenant.status,
      lastActivityAt: sources.lastActivityAt(tenantId),
      totalUsers,
      activeUsers,
      previousActiveUsers,
      activeUserRatio: Math.min(Math.round(divideOrZero(activeUsers, totalUsers) * 100), 100),
      activeUsersTrendPercentage: this.calculateTrendPercentage(activeUsers, previousActiveUsers),
      logins,
      averageDailyLogins: this.roundToOneDecimal(logins / windowDays),
      averageWeeklyLogins: this.roundToOneDecimal((logins / windowDays) * DAYS_PER_WEEK),
      publishedCourses: sources.publishedCourses(tenantId),
      enrollments: activityCount(ACTIVITY_LOG_ACTION_TYPES.ENROLL_COURSE),
      courseStarts,
      courseCompletions,
      aiMentorSessions,
      featuresInUse,
      features,
    };
  }

  private buildFeatureUsage(tenantId: string, sources: TenantUsageSources) {
    const assistantMessagesFrom = (source: string) => sources.assistantMessages(tenantId, source);
    const activityCount = (actionType: ActivityLogActionType) =>
      sources.activities(tenantId, actionType);
    const isPluginConnected = (pluginFeature: TenantUsagePluginFeature) =>
      sources.pluginSecrets(tenantId, PLUGIN_CONNECTION_SECRET_NAMES[pluginFeature]) > 0;

    const usageCountByFeature: Record<TenantUsageFeature, number> = {
      [TENANT_USAGE_FEATURES.AI_MENTOR]: sources.aiMentorThreads(tenantId),
      [TENANT_USAGE_FEATURES.AI_ASSISTANT]: assistantMessagesFrom(AI_CONVERSATION_SOURCES.MENTINGO),
      [TENANT_USAGE_FEATURES.MCP]: sources.mcpToolCalls(tenantId),
      [TENANT_USAGE_FEATURES.SLACK_BOT]: assistantMessagesFrom(AI_CONVERSATION_SOURCES.SLACK),
      [TENANT_USAGE_FEATURES.SSO]: sources.oauthLogins(tenantId),
      [TENANT_USAGE_FEATURES.DIRECTORY_SYNC]: sources.directorySyncConnections(tenantId),
      [TENANT_USAGE_FEATURES.INTEGRATION_API]: sources.integrationKeysUsed(tenantId),
      [TENANT_USAGE_FEATURES.AUTOMATIONS]: sources.enabledAutomations(tenantId),
      [TENANT_USAGE_FEATURES.SCORM]: activityCount(ACTIVITY_LOG_ACTION_TYPES.PLAY_SCORM),
      [TENANT_USAGE_FEATURES.LIVE_TRAINING]: sources.liveTrainingSessions(tenantId),
      [TENANT_USAGE_FEATURES.LEARNING_PATHS]:
        activityCount(ACTIVITY_LOG_ACTION_TYPES.ENROLL_LEARNING_PATH) +
        activityCount(ACTIVITY_LOG_ACTION_TYPES.START_LEARNING_PATH) +
        activityCount(ACTIVITY_LOG_ACTION_TYPES.COMPLETE_LEARNING_PATH),
      [TENANT_USAGE_FEATURES.PHISHING_PLUGIN]: Number(
        isPluginConnected(TENANT_USAGE_FEATURES.PHISHING_PLUGIN),
      ),
      [TENANT_USAGE_FEATURES.COMPETENCIES_PLUGIN]: Number(
        isPluginConnected(TENANT_USAGE_FEATURES.COMPETENCIES_PLUGIN),
      ),
      [TENANT_USAGE_FEATURES.CONTENT_MARKETPLACE_PLUGIN]: sources.marketplaceCoursesAdded(tenantId),
    };

    return TENANT_USAGE_FEATURE_ORDER.map((feature) => {
      const isAvailable = match(feature)
        .with(P.union(...TENANT_USAGE_PLUGIN_FEATURES), (pluginFeature) =>
          isPluginConnected(pluginFeature),
        )
        .otherwise(() => true);
      const usageCount = isAvailable ? usageCountByFeature[feature] : 0;

      return { feature, usageCount, isInUse: usageCount > 0, isAvailable };
    });
  }

  private calculateTrendPercentage(currentCount: number, previousCount: number): number | null {
    if (currentCount === 0 && previousCount === 0) return null;
    if (previousCount === 0) return 100;

    return Math.round(((currentCount - previousCount) / previousCount) * 100);
  }

  private roundToOneDecimal(value: number) {
    return Math.round(value * 10) / 10;
  }

  private toCountLookup(rows: TenantCountRow[]): CountLookup {
    const countByTenant = new Map(rows.map(({ tenantId, count }) => [tenantId, Number(count)]));

    return (tenantId) => countByTenant.get(tenantId) ?? 0;
  }

  private toLabeledCountLookup(rows: TenantLabeledCountRow[]): LabeledCountLookup {
    const countByTenantAndLabel = new Map(
      rows.map(({ tenantId, label, count }) => [`${tenantId}:${label}`, Number(count)]),
    );

    return (tenantId, label) => countByTenantAndLabel.get(`${tenantId}:${label}`) ?? 0;
  }
}
