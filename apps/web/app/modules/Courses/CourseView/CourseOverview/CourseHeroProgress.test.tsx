import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWith } from "~/utils/testUtils";

import CourseHeroProgress from "./CourseHeroProgress";

describe("CourseHeroProgress", () => {
  it("shows the backend progress with the chapter count", () => {
    renderWith().render(
      <CourseHeroProgress
        completedChapterCount={3}
        courseChapterCount={7}
        progressPercentage={43}
      />,
    );

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "43");
    expect(screen.getByText("43%")).toBeInTheDocument();
    expect(screen.getAllByText("3 of 7 chapters").length).toBeGreaterThan(0);
  });

  it("shows zero progress for a course without chapters", () => {
    renderWith().render(
      <CourseHeroProgress
        completedChapterCount={0}
        courseChapterCount={0}
        progressPercentage={0}
      />,
    );

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });
});
