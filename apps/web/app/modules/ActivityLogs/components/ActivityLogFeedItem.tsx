import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AccordionContent, AccordionItem, AccordionTrigger } from "~/components/ui/accordion";
import { cn } from "~/lib/utils";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { ACTIVITY_LOGS_PAGE_HANDLES } from "../../../../e2e/data/activity-logs/handles";
import {
  getActivityLogActionConfig,
  getActivityLogActionLabel,
  getActivityLogEntityLabel,
} from "../activityLogs.utils";
import { getActivityLogResourceName } from "../utils/getActivityLogResourceName";

import { ActivityLogMetadata } from "./ActivityLogMetadata";

import type { ActivityLogItem } from "../activityLogs.utils";

type ActivityLogFeedItemProps = {
  item: ActivityLogItem;
};

/** One event as a sentence: who did what, and to which resource. Expands into the saved details. */
export const ActivityLogFeedItem = ({ item }: ActivityLogFeedItemProps) => {
  const { t, i18n } = useTranslation();
  const {
    icon: ActionIcon,
    badgeClassName,
    iconClassName,
  } = getActivityLogActionConfig(item.actionType);
  const resolvedName = getActivityLogResourceName(t, item);
  const resourceName =
    resolvedName ?? (item.resourceId ? t("activityLogsView.fallbacks.nameUnavailable") : null);

  return (
    <AccordionItem value={item.id} className="border-b border-mds-border last:border-b-0">
      <AccordionTrigger
        data-testid={ACTIVITY_LOGS_PAGE_HANDLES.row(item.id)}
        className="gap-mds-12 px-mds-8 py-mds-12 text-left font-normal hover:bg-mds-bg-surface hover:no-underline data-[state=open]:bg-mds-bg-surface [&>svg]:shrink-0 [&>svg]:text-mds-text-muted [&[data-state=open]>svg]:rotate-180"
      >
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full border",
            badgeClassName,
          )}
        >
          <ActionIcon className={cn("size-5", iconClassName)} aria-hidden />
        </span>
        <span className="min-w-0 flex-1 text-sm leading-snug">
          <span className="block text-mds-text-body">
            <span className="break-all font-bold text-mds-text">{item.actorEmail}</span>
            {" · "}
            {getActivityLogActionLabel(t, item.actionType)}
          </span>
          <span className="mt-mds-4 block break-words text-mds-text-muted">
            {item.resourceType && getActivityLogEntityLabel(t, item.resourceType)}
            {item.resourceType && resourceName && ": "}
            {resourceName && <span className="text-mds-text">{resourceName}</span>}
          </span>
        </span>
        <time
          dateTime={item.createdAt}
          className="shrink-0 whitespace-nowrap text-sm text-mds-text-muted"
        >
          {formatLocalizedDate(i18n.language, item.createdAt, "HH:mm:ss")}
        </time>
        <ChevronDown className="size-4 transition-transform duration-200" aria-hidden />
      </AccordionTrigger>
      <AccordionContent className="bg-mds-bg-surface px-mds-8 pb-mds-16 pt-0 sm:pl-16">
        {item.resourceId && (
          <p className="mb-mds-12 break-all text-xs text-mds-text-muted">
            {t("activityLogsView.details.resourceId")}:{" "}
            <span className="font-mono text-mds-text-body">{item.resourceId}</span>
          </p>
        )}
        <ActivityLogMetadata metadata={item.metadata} />
      </AccordionContent>
    </AccordionItem>
  );
};
