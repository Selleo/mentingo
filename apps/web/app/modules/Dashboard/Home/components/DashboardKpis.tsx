import {
  DASHBOARD_DEADLINE_RISK_URGENCY_ORDERS,
  PERMISSIONS,
  hasAnyPermission,
} from "@repo/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { useDashboardDeadlineRiskCourses } from "~/api/queries/useDashboardDeadlineRiskCourses";
import { useReportResult } from "~/api/queries/useReportResult";
import { KpiStrip } from "~/components/KpiStrip/KpiStrip";
import { Skeleton } from "~/components/ui/skeleton";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import {
  DEFAULT_REPORT_CONFIGURATION,
  DEFAULT_REPORT_PAGE_SIZE,
} from "~/modules/Reports/constants/reports.constants";
import { getDueWithinReportLink } from "~/modules/Reports/utils/dueDateReport.utils";
import { toReportsQuery } from "~/modules/Reports/utils/reportQuery.utils";
import { formatReportPercent } from "~/modules/Reports/utils/reports.utils";

import { DASHBOARD_WIDGET_HANDLES } from "../../../../../e2e/data/dashboard/handles";

const REPORTS_LINK = "/reports";
/** The window the API counts as "due soon". */
const DUE_SOON_DAYS = 7;

/** Organisation figures over the widgets, for people who can read reports. */
export function DashboardKpis() {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { data: currentUser } = useCurrentUser();
  const permissions = currentUser?.permissions ?? [];

  const canReadReports = hasAnyPermission(permissions, [
    PERMISSIONS.REPORT_READ,
    PERMISSIONS.MANAGED_GROUP_RESULTS_READ,
  ]);
  const canReadDeadlineRisks = hasAnyPermission(permissions, [
    PERMISSIONS.STATISTICS_READ,
    PERMISSIONS.MANAGED_GROUP_RESULTS_READ,
  ]);

  const reportQuery = useMemo(() => {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    return toReportsQuery(
      DEFAULT_REPORT_CONFIGURATION,
      language,
      timeZone,
      1,
      DEFAULT_REPORT_PAGE_SIZE,
    );
  }, [language]);

  const { data: report, isLoading } = useReportResult(reportQuery, canReadReports);
  // Same query as the deadline risks widget, so both share one request.
  const { data: deadlineRisks, isLoading: isLoadingDeadlineRisks } =
    useDashboardDeadlineRiskCourses(
      language,
      DASHBOARD_DEADLINE_RISK_URGENCY_ORDERS.MOST_URGENT,
      canReadReports && canReadDeadlineRisks,
    );

  if (!canReadReports) return null;
  if (isLoading || isLoadingDeadlineRisks)
    return <Skeleton className="h-44 w-full rounded-mds-card" />;
  // The widgets below still work without the figures, so a failed report leaves no gap.
  if (!report) return null;

  const { metrics } = report;
  const coursesAtRisk = deadlineRisks?.pages[0]?.pagination.totalItems;
  const link = { to: REPORTS_LINK, label: t("dashboardHome.kpis.details") };

  return (
    <KpiStrip
      ariaLabel={t("reports.metrics.title")}
      valueTestId={DASHBOARD_WIDGET_HANDLES.KPI_VALUE}
      items={[
        {
          key: "activeLearners",
          label: t("reports.metrics.activeLearners"),
          value: metrics.activeLearners30d,
          unit: `/ ${metrics.learners}`,
          rate: metrics.learners ? (metrics.activeLearners30d * 100) / metrics.learners : 0,
          caption: t("dashboardHome.kpis.activeLearnersCaption"),
          link,
        },
        {
          key: "completionRate",
          label: t("reports.metrics.completionRate"),
          value: formatReportPercent(metrics.courseCompletionRate),
          rate: metrics.courseCompletionRate,
          caption: t("reports.metrics.ofMatchingEnrollments"),
          link,
        },
        ...(coursesAtRisk === undefined
          ? []
          : [
              {
                key: "deadlineRisks",
                label: t("dashboardHome.kpis.coursesAtRisk"),
                value: coursesAtRisk,
                caption: t("dashboardHome.kpis.coursesAtRiskCaption"),
                isHighlighted: coursesAtRisk > 0,
                link: { ...link, to: getDueWithinReportLink(DUE_SOON_DAYS, reportQuery.timezone) },
              },
            ]),
        {
          key: "certificates",
          label: t("reports.metrics.activeCertificates"),
          value: metrics.activeCertificates,
          caption: t("reports.metrics.activeCertificateContext"),
          link,
        },
      ]}
    />
  );
}
