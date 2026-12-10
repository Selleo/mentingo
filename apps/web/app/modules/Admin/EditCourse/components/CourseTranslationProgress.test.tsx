import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseTranslationProgress } from "./CourseTranslationProgress";

describe("CourseTranslationProgress", () => {
  it("shows preparation before the new job is acknowledged even if a previous job failed", () => {
    renderWith().render(
      <CourseTranslationProgress status="failed" completedFields={7} totalFields={12} isStarting />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Preparing translation");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("shows real counts during translation and switches to saving when all fields are ready", () => {
    const { rerender } = renderWith().render(
      <CourseTranslationProgress status="running" completedFields={3} totalFields={12} />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("3 of 12 items");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "3 of 12 items");

    rerender(<CourseTranslationProgress status="running" completedFields={12} totalFields={12} />);
    expect(screen.getByRole("status")).toHaveTextContent("Saving translations");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

    rerender(
      <CourseTranslationProgress status="completed" completedFields={12} totalFields={12} />,
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
