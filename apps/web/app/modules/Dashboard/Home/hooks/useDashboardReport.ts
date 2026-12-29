import { PERMISSIONS, hasAnyPermission } from "@repo/shared";
import { useMemo } from "react";

import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { useReportResult } from "~/api/queries/useReportResult";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import {
  DEFAULT_REPORT_CONFIGURATION,
  DEFAULT_REPORT_PAGE_SIZE,
} from "~/modules/Reports/constants/reports.constants";
import { toReportsQuery } from "~/modules/Reports/utils/reportQuery.utils";

/** The organisation report behind the key figures and course bars, fetched once for both. */
export function useDashboardReport() {
  const language = useLanguageStore((state) => state.language);
  const { data: currentUser } = useCurrentUser();
  const canReadReports = hasAnyPermission(currentUser?.permissions ?? [], [
    PERMISSIONS.REPORT_READ,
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

  return { canReadReports, report, isLoading, timezone: reportQuery.timezone };
}
