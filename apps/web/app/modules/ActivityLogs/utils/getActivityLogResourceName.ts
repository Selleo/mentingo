import { ACTIVITY_LOG_ACTION_TYPES, ACTIVITY_LOG_RESOURCE_TYPES } from "@repo/shared";
import { P, match } from "ts-pattern";

import type { ActivityLogItem } from "../activityLogs.utils";
import type i18next from "i18next";

type ActivityLogContext = Record<string, unknown>;

const getActivityLogContext = (metadata: unknown): ActivityLogContext => {
  if (typeof metadata !== "object" || metadata === null || Array.isArray(metadata)) return {};

  const { context } = metadata as { context?: unknown };

  if (typeof context !== "object" || context === null || Array.isArray(context)) return {};

  return context as ActivityLogContext;
};

const getContextString = (context: ActivityLogContext, key: string) => {
  const value = context[key];

  return typeof value === "string" && value.trim() ? value : null;
};

const getContextCount = (context: ActivityLogContext, key: string) => {
  const value = context[key];

  if (typeof value === "number") return Number.isFinite(value) ? value : null;

  const countText = getContextString(context, key);

  if (countText === null) return null;

  const count = Number(countText);

  return Number.isFinite(count) ? count : null;
};

const getCountSummary = (
  t: typeof i18next.t,
  summaryKey: "courses" | "users",
  context: ActivityLogContext,
  countKey: string,
) => {
  const count = getContextCount(context, countKey);

  if (count === null) return null;

  return t(`activityLogsView.resourceSummaries.${summaryKey}`, { count });
};

const getIntegrationName = (t: typeof i18next.t, context: ActivityLogContext) => {
  const loginMethod = getContextString(context, "loginMethod");

  if (loginMethod) {
    const loginMethodName = t(`loginMethods.${loginMethod}`, { defaultValue: loginMethod });

    return `${t("loginMethods.title")}: ${loginMethodName}`;
  }

  const integration = getContextString(context, "integration");

  if (integration) {
    return integration
      .split(", ")
      .map((serviceName) =>
        t(`environmentConfigurationView.dialog.serviceNames.${serviceName}`, {
          defaultValue: serviceName,
        }),
      )
      .join(", ");
  }

  const mcpTool = getContextString(context, "tool");

  return mcpTool ? `MCP: ${mcpTool}` : null;
};

/**
 * Returns the resource name of an activity log entry. Entries that do not point at a single
 * named record (settings, integrations, bulk actions) are described from their metadata.
 */
export const getActivityLogResourceName = (
  t: typeof i18next.t,
  activityLog: Pick<ActivityLogItem, "resourceName" | "resourceType" | "actionType" | "metadata">,
): string | null => {
  if (activityLog.resourceName) return activityLog.resourceName;

  const context = getActivityLogContext(activityLog.metadata);

  return match(activityLog)
    .with(
      {
        actionType: P.union(
          ACTIVITY_LOG_ACTION_TYPES.BULK_COURSE_CATEGORY_UPDATE,
          ACTIVITY_LOG_ACTION_TYPES.BULK_COURSE_STATUS_UPDATE,
        ),
      },
      () => getCountSummary(t, "courses", context, "updatedCount"),
    )
    .with({ actionType: ACTIVITY_LOG_ACTION_TYPES.USERS_IMPORT }, () =>
      getCountSummary(t, "users", context, "importedUsersCount"),
    )
    .with(
      {
        actionType: P.union(
          ACTIVITY_LOG_ACTION_TYPES.SEND_PASSWORD_RESET_EMAIL,
          ACTIVITY_LOG_ACTION_TYPES.RESEND_PASSWORD_CREATION_EMAIL,
        ),
      },
      () => getCountSummary(t, "users", context, "sentCount"),
    )
    .with({ resourceType: ACTIVITY_LOG_RESOURCE_TYPES.SETTINGS }, () =>
      t("activityLogsView.resourceSummaries.platformSettings"),
    )
    .with({ resourceType: ACTIVITY_LOG_RESOURCE_TYPES.INTEGRATION }, () =>
      getIntegrationName(t, context),
    )
    .otherwise(() => null);
};
