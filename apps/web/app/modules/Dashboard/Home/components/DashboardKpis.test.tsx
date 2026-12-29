import { PERMISSIONS } from "@repo/shared";
import { screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { useDashboardDeadlineRiskCourses } from "~/api/queries/useDashboardDeadlineRiskCourses";
import { useReportResult } from "~/api/queries/useReportResult";
import { renderWith } from "~/utils/testUtils";

import { DASHBOARD_WIDGET_HANDLES } from "../../../../../e2e/data/dashboard/handles";

import { DashboardKpis } from "./DashboardKpis";

import type { PermissionKey } from "@repo/shared";

vi.mock("~/api/queries/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("~/api/queries/useDashboardDeadlineRiskCourses", () => ({
  useDashboardDeadlineRiskCourses: vi.fn(),
}));
vi.mock("~/api/queries/useReportResult", () => ({ useReportResult: vi.fn() }));

const REPORT = {
  metrics: {
    learners: 10,
    activeLearners30d: 4,
    courseCompletionRate: 50,
    activeCertificates: 3,
  },
};

const mockData = (permissions: PermissionKey[], report: unknown, coursesAtRisk?: number) => {
  vi.mocked(useCurrentUser).mockReturnValue({ data: { permissions } } as ReturnType<
    typeof useCurrentUser
  >);
  vi.mocked(useReportResult).mockReturnValue({ data: report, isLoading: false } as ReturnType<
    typeof useReportResult
  >);
  vi.mocked(useDashboardDeadlineRiskCourses).mockReturnValue({
    data:
      coursesAtRisk === undefined
        ? undefined
        : { pages: [{ pagination: { totalItems: coursesAtRisk } }] },
    isLoading: false,
  } as ReturnType<typeof useDashboardDeadlineRiskCourses>);
};

const renderKpis = () =>
  renderWith({ withQuery: true }).render(
    <MemoryRouter>
      <DashboardKpis />
    </MemoryRouter>,
  );

describe("DashboardKpis", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows courses at risk to people who can read deadline risks", () => {
    mockData([PERMISSIONS.REPORT_READ, PERMISSIONS.STATISTICS_READ], REPORT, 2);
    renderKpis();

    expect(screen.getAllByTestId(DASHBOARD_WIDGET_HANDLES.KPI_VALUE)).toHaveLength(4);
  });

  it("leaves out courses at risk and skips the request without that permission", () => {
    mockData([PERMISSIONS.REPORT_READ], REPORT);
    renderKpis();

    expect(screen.getAllByTestId(DASHBOARD_WIDGET_HANDLES.KPI_VALUE)).toHaveLength(3);
    expect(vi.mocked(useDashboardDeadlineRiskCourses).mock.calls[0]?.[2]).toBe(false);
  });

  it("shows nothing without report access or when the report fails", () => {
    mockData([], undefined);
    renderKpis();
    expect(vi.mocked(useReportResult).mock.calls[0]?.[1]).toBe(false);

    mockData([PERMISSIONS.REPORT_READ], undefined);
    renderKpis();
    expect(screen.queryByTestId(DASHBOARD_WIDGET_HANDLES.KPI_VALUE)).not.toBeInTheDocument();
  });
});
