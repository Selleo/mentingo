import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { COURSE_OVERVIEW_HANDLES } from "../../../../../e2e/data/courses/handles";

import { CourseHeroMeta } from "./CourseHeroMeta";

type TestChapter = { estimatedDurationSeconds: number; lessonCount: number; quizCount: number };

const { courseState } = vi.hoisted(() => ({
  courseState: { chapters: [] as TestChapter[] },
}));

vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({ course: { chapters: courseState.chapters } }),
}));

describe("CourseHeroMeta", () => {
  beforeEach(() => {
    courseState.chapters = [];
  });

  it("shows the course length next to the content counts", () => {
    courseState.chapters = [{ estimatedDurationSeconds: 1800, lessonCount: 3, quizCount: 1 }];

    renderWith().render(<CourseHeroMeta />);

    expect(screen.getByTestId(COURSE_OVERVIEW_HANDLES.HERO_META)).toHaveTextContent("30 min");
    expect(screen.getByText("3 Lessons · 1 Quiz")).toBeInTheDocument();
  });

  it("leaves out the length when it cannot be estimated", () => {
    courseState.chapters = [{ estimatedDurationSeconds: 0, lessonCount: 9, quizCount: 5 }];

    renderWith().render(<CourseHeroMeta />);

    expect(screen.getByTestId(COURSE_OVERVIEW_HANDLES.HERO_META)).not.toHaveTextContent("min");
    expect(screen.getByText("9 Lessons · 5 Quizzes")).toBeInTheDocument();
  });

  it("renders nothing for an empty course", () => {
    renderWith().render(<CourseHeroMeta />);

    expect(screen.queryByTestId(COURSE_OVERVIEW_HANDLES.HERO_META)).not.toBeInTheDocument();
  });
});
