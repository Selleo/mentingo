import { useTranslation } from "react-i18next";

import { KpiStrip } from "~/components/KpiStrip/KpiStrip";
import { Skeleton } from "~/components/ui/skeleton";

import { LEARNING_OVERVIEW_HANDLES } from "../../../../e2e/data/reports/handles";
import { useLearningOverview } from "../hooks/useLearningOverview";
import { formatReportPercent } from "../utils/reports.utils";

import type { LearningScope } from "../hooks/useLearningOverview";

/** Key figures of one person or group. Hidden without report access. */
export function LearningKpis({ scope }: { scope: LearningScope }) {
  const { t } = useTranslation();
  const { canReadReports, report, isLoading, overdueCount } = useLearningOverview(scope);

  if (!canReadReports) return null;
  if (isLoading) return <Skeleton className="h-44 w-full rounded-mds-card" />;
  if (!report) return null;

  const { metrics } = report;

  return (
    <KpiStrip
      ariaLabel={t("reports.metrics.title")}
      items={[
        {
          key: "averageProgress",
          label: t("reports.metrics.averageProgress"),
          value: formatReportPercent(metrics.averageProgress),
          rate: metrics.averageProgress,
          caption: t("learningOverview.allCourses"),
        },
        {
          key: "overdue",
          label: t("learningOverview.overdue"),
          value: overdueCount ?? "–",
          caption: t("learningOverview.overdueCaption"),
          isHighlighted: Boolean(overdueCount),
          testId: LEARNING_OVERVIEW_HANDLES.OVERDUE,
        },
        {
          key: "completed",
          label: t("learningOverview.completed"),
          value: metrics.courseCompletions,
          unit: `/ ${metrics.courseEnrollments}`,
          rate: metrics.courseCompletionRate,
          caption: t("learningOverview.completedCaption"),
        },
        {
          key: "certificates",
          label: t("reports.metrics.activeCertificates"),
          value: metrics.activeCertificates,
          caption: t("reports.metrics.activeCertificateContext"),
        },
      ]}
    />
  );
}
