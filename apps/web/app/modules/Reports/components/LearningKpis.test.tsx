import { PERMISSIONS } from "@repo/shared";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LEARNING_OVERVIEW_HANDLES } from "../../../../e2e/data/reports/handles";

import { LearningCourses } from "./LearningCourses";
import { LearningKpis } from "./LearningKpis";

import type { ReportsQuery } from "../types/reports-api.types";

const state = vi.hoisted(() => ({ permissions: [] as string[], runReport: vi.fn() }));

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("~/api/queries/useCurrentUser", () => ({
  useCurrentUser: () => ({ data: { permissions: state.permissions } }),
}));
vi.mock("~/api/queries/useReportResult", () => ({ useReportResult: state.runReport }));
vi.mock("./ReportCourseResultsTable", () => ({ ReportCourseResultsTable: () => null }));

const mockReports = (overdueCount: number) =>
  state.runReport.mockImplementation((query: ReportsQuery) => ({
    data: {
      metrics: {
        averageProgress: 40,
        courseCompletions: 2,
        courseEnrollments: query.filter ? overdueCount : 5,
        courseCompletionRate: 40,
        activeCertificates: 1,
      },
      breakdowns: { courses: [] },
    },
  }));

describe("Learning overview", () => {
  beforeEach(() => {
    state.runReport.mockReset();
    state.permissions = [PERMISSIONS.REPORT_READ];
    mockReports(3);
  });

  it("shows overdue enrollments separately from all enrollments", () => {
    render(<LearningKpis scope={{ type: "group", id: "group-1", label: "Sales" }} />);

    expect(screen.getByTestId(LEARNING_OVERVIEW_HANDLES.OVERDUE)).toHaveTextContent("3");
    expect(screen.getByText("/ 5")).toBeInTheDocument();
  });

  it("limits a group to its members and a person to their own results", () => {
    const { rerender } = render(
      <LearningKpis scope={{ type: "group", id: "group-1", label: "Sales" }} />,
    );
    expect(state.runReport).toHaveBeenCalledWith(
      expect.objectContaining({ view: "organisation", groupIds: ["group-1"] }),
      true,
    );

    rerender(<LearningKpis scope={{ type: "learner", id: "user-1", label: "Ola Nowak" }} />);
    expect(state.runReport).toHaveBeenCalledWith(
      expect.objectContaining({ view: "learner", subjectId: "user-1", groupIds: [] }),
      true,
    );
  });

  it("shows nothing and requests nothing without report access", () => {
    state.permissions = [];
    const { container } = render(
      <>
        <LearningKpis scope={{ type: "group", id: "group-1", label: "Sales" }} />
        <LearningCourses scope={{ type: "group", id: "group-1", label: "Sales" }} />
      </>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(state.runReport).not.toHaveBeenCalledWith(expect.anything(), true);
  });
});
