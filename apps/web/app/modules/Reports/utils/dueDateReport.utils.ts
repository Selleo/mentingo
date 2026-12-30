import { addDays, format } from "date-fns";

import {
  DEFAULT_REPORT_CONFIGURATION,
  EMPTY_FILTERS,
  REPORT_CONFIGURATION_SEARCH_PARAM,
} from "../constants/reports.constants";

import type { ReportConfiguration, ReportFilterTree } from "../types/reports.types";

/** Unfinished learning whose deadline is at most this many days away; -1 leaves only overdue. */
export const getDueWithinFilters = (days: number): ReportFilterTree => ({
  ...EMPTY_FILTERS,
  conditions: [
    {
      id: "dueDate",
      field: "dueDate",
      operator: "lte",
      value: format(addDays(new Date(), days), "yyyy-MM-dd"),
    },
    { id: "status", field: "status", operator: "neq", value: "completed" },
  ],
});

export const getDueWithinReportLink = (days: number, timezone: string) => {
  const configuration: ReportConfiguration = {
    ...DEFAULT_REPORT_CONFIGURATION,
    timezone,
    filters: getDueWithinFilters(days),
  };
  const searchParams = new URLSearchParams({
    [REPORT_CONFIGURATION_SEARCH_PARAM]: JSON.stringify(configuration),
  });

  return `/reports?${searchParams}`;
};
