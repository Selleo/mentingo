import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TooltipProvider } from "~/components/ui/tooltip";
import { renderWith } from "~/utils/testUtils";

import { CourseAdminStatisticsCard } from "./CourseAdminStatisticsCard";

describe("CourseAdminStatisticsCard", () => {
  it("shows a percentage with its sign, a progress bar and the caption", () => {
    renderWith().render(
      <TooltipProvider>
        <CourseAdminStatisticsCard
          data-testid="completion-card"
          title="Completion rate"
          tooltipText="Share of learners who finished the course."
          statistic={12}
          type="percentage"
          caption="5 of 41 people"
        />
      </TooltipProvider>,
    );

    expect(screen.getByTestId("completion-card")).toHaveTextContent("12%");
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.getByText("5 of 41 people")).toBeInTheDocument();
  });

  it("shows a plain number without a progress bar", () => {
    renderWith().render(
      <TooltipProvider>
        <CourseAdminStatisticsCard
          data-testid="enrolled-card"
          title="Total enrolled"
          tooltipText="Learners enrolled in the course."
          statistic={41}
        />
      </TooltipProvider>,
    );

    expect(screen.getByTestId("enrolled-card")).toHaveTextContent("41");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
