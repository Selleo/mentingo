import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { REPORT_CONFIGURATION_SEARCH_PARAM } from "../constants/reports.constants";

import { getDueWithinReportLink } from "./dueDateReport.utils";
import { parseReportConfiguration } from "./reportConfigurationParser.utils";

describe("getDueWithinReportLink", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 30, 12));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens a configuration the reports page accepts", () => {
    const url = new URL(getDueWithinReportLink(7, "Europe/Warsaw"), "https://example.com");
    const configuration = parseReportConfiguration(
      url.searchParams.get(REPORT_CONFIGURATION_SEARCH_PARAM),
    );

    expect(url.pathname).toBe("/reports");
    expect(configuration?.timezone).toBe("Europe/Warsaw");
    expect(configuration?.filters.conditions).toEqual([
      expect.objectContaining({ field: "dueDate", operator: "lte", value: "2026-02-06" }),
      expect.objectContaining({ field: "status", operator: "neq", value: "completed" }),
    ]);
  });
});
