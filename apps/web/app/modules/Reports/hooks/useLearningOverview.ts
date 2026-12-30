import { PERMISSIONS, hasAnyPermission } from "@repo/shared";
import { useMemo } from "react";
import { match } from "ts-pattern";

import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { useReportResult } from "~/api/queries/useReportResult";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { DEFAULT_REPORT_CONFIGURATION } from "../constants/reports.constants";
import { getDueWithinFilters } from "../utils/dueDateReport.utils";
import { toReportsQuery } from "../utils/reportQuery.utils";

import type { ReportConfiguration } from "../types/reports.types";

export type LearningScope = { type: "learner" | "group"; id: string; label: string };

const OVERDUE_DAYS = -1;

/** Results of one person or group over their courses; requests nothing without report access. */
export function useLearningOverview({ type, id, label }: LearningScope) {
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

  return {
    canReadReports,
    report,
    isLoading,
    isFetching,
    overdueCount: overdueReport?.metrics.courseEnrollments,
  };
}
