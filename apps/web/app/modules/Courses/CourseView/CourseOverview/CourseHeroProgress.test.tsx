import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWith } from "~/utils/testUtils";

import CourseHeroProgress from "./CourseHeroProgress";

describe("CourseHeroProgress", () => {
  it("shows the share of completed lessons", () => {
    renderWith().render(<CourseHeroProgress completedLessonCount={13} lessonCount={30} />);

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "43");
    expect(screen.getByText("43%")).toBeInTheDocument();
    expect(screen.getAllByText("13 of 30 lessons").length).toBeGreaterThan(0);
  });

  it("shows zero progress for a course without lessons", () => {
    renderWith().render(<CourseHeroProgress completedLessonCount={0} lessonCount={0} />);

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });
});
