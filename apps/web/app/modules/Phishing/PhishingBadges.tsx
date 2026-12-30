import { useTranslation } from "react-i18next";

import { StatusBadge } from "~/components/ui/status-badge";

import type { ComponentProps } from "react";

type BadgeVariant = ComponentProps<typeof StatusBadge>["variant"];

const CAMPAIGN_STATUS_VARIANTS: Record<string, BadgeVariant> = {
  scheduled: "warning",
  completed: "positive",
  cancelled: "neutral",
};

const COURSE_STATUS_VARIANTS: Record<string, BadgeVariant> = {
  not_enrolled: "neutral",
  not_started: "neutral",
  in_progress: "progress",
  completed: "positive",
};

export function PhishingStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();

  return (
    <StatusBadge hasDot variant={CAMPAIGN_STATUS_VARIANTS[status] ?? "neutral"}>
      {t(`phishing.status.${status}`)}
    </StatusBadge>
  );
}

export function PhishingCourseStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();

  return (
    <StatusBadge hasDot variant={COURSE_STATUS_VARIANTS[status] ?? "neutral"}>
      {t(`phishing.courseStatuses.${status}`, { defaultValue: status })}
    </StatusBadge>
  );
}
