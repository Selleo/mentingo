import { PERMISSIONS, hasAnyPermission } from "@repo/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { useReportResult } from "~/api/queries/useReportResult";
import { KpiStrip } from "~/components/KpiStrip/KpiStrip";
import { Skeleton } from "~/components/ui/skeleton";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { LEARNING_OVERVIEW_HANDLES } from "../../../../e2e/data/reports/handles";
import { DEFAULT_REPORT_CONFIGURATION } from "../constants/reports.constants";
import { getDueWithinFilters } from "../utils/dueDateReport.utils";
import { toReportsQuery } from "../utils/reportQuery.utils";
import { formatReportPercent } from "../utils/reports.utils";

import { ReportCourseResultsTable } from "./ReportCourseResultsTable";

import type { ReportConfiguration } from "../types/reports.types";

type LearningOverviewProps = {
  scope: { type: "learner" | "group"; id: string; label: string };
};

const OVERDUE_DAYS = -1;

/** Results of one person or group: key figures over their courses. Hidden without report access. */
export function LearningOverview({ scope: { type, id, label } }: LearningOverviewProps) {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { data: currentUser } = useCurrentUser();
  const canReadReports = hasAnyPermission(currentUser?.permissions ?? [], [
    PERMISSIONS.REPORT_READ,
    PERMISSIONS.MANAGED_GROUP_RESULTS_READ,
  ]);

  const { reportQuery, overdueQuery } = useMemo(() => {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    const scopeConfiguration: Pick<ReportConfiguration, "view" | "subject" | "groupIds"> = match(
      type,
    )
      .with("learner", () => ({
        view: "learner" as const,
        subject: { id, name: label, type: "learner" as const },
        groupIds: [],
      }))
      .with("group", () => ({ view: "organisation" as const, subject: null, groupIds: [id] }))
      .exhaustive();
    const configuration = { ...DEFAULT_REPORT_CONFIGURATION, ...scopeConfiguration };

    return {
      reportQuery: toReportsQuery(configuration, language, timeZone, 1, 1),
      overdueQuery: toReportsQuery(
        { ...configuration, filters: getDueWithinFilters(OVERDUE_DAYS) },
        language,
        timeZone,
        1,
        1,
      ),
    };
  }, [id, label, language, type]);

  const { data: report, isLoading, isFetching } = useReportResult(reportQuery, canReadReports);
  const { data: overdueReport } = useReportResult(overdueQuery, canReadReports);

  if (!canReadReports) return null;
  if (isLoading) return <Skeleton className="h-44 w-full rounded-mds-card" />;
  if (!report) return null;

  const { metrics, breakdowns } = report;
  const overdueCount = overdueReport?.metrics.courseEnrollments;

  return (
    <div className="flex flex-col gap-mds-24" data-testid={LEARNING_OVERVIEW_HANDLES.ROOT}>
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
      <section className="flex flex-col gap-mds-12">
        <h2 className="text-base font-bold text-mds-text">{t("learningOverview.courses")}</h2>
        <ReportCourseResultsTable courses={breakdowns.courses} isFetching={isFetching} />
      </section>
    </div>
  );
}
