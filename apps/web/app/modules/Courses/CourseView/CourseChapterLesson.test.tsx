import { LESSON_TYPES } from "@repo/shared";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseChapterLesson } from "./CourseChapterLesson";

import type { Lesson } from "./CourseChapter";

const courseAccess = vi.hoisted(() => ({ isPreviewMode: false }));

vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({
    isCourseStudentModeActive: false,
    isPreviewMode: courseAccess.isPreviewMode,
  }),
}));

const createLesson = (overrides: Partial<Lesson> = {}): Lesson =>
  ({
    id: "lesson-1",
    title: "Getting started",
    status: "not_started",
    type: LESSON_TYPES.CONTENT,
    quizQuestionCount: null,
    hasAccess: true,
    ...overrides,
  }) as Lesson;

describe("CourseChapterLesson", () => {
  beforeEach(() => {
    courseAccess.isPreviewMode = false;
  });

  it("shows only the title in the row and reveals the localized type when hovering the icon", async () => {
    const user = userEvent.setup();
    renderWith().render(<CourseChapterLesson lesson={createLesson()} />);

    expect(screen.getByTestId("lesson-title")).toHaveTextContent("Getting started");
    expect(screen.queryByText("Content")).not.toBeInTheDocument();

    await user.hover(screen.getByRole("img", { name: "Content" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Content");
  });

  it("shows the quiz question count next to the type icon of a blocked lesson", async () => {
    const user = userEvent.setup();
    renderWith().render(
      <CourseChapterLesson
        lesson={createLesson({
          hasAccess: false,
          type: LESSON_TYPES.QUIZ,
          quizQuestionCount: 3,
        })}
      />,
    );

    expect(screen.getByTestId("lesson-title")).toHaveTextContent("Getting started");
    expect(screen.getByText("3 questions")).toBeInTheDocument();
    expect(screen.queryByText("Quiz")).not.toBeInTheDocument();
    await user.hover(screen.getByRole("img", { name: "Quiz" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Quiz");
  });

  it("shows the lesson duration and its status as text for screen readers", () => {
    renderWith().render(
      <CourseChapterLesson
        lesson={createLesson({ status: "completed", estimatedDurationSeconds: 400 })}
      />,
    );

    expect(screen.getByText("06:40")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toHaveClass("sr-only");
  });

  it("shows the lesson type instead of a status outside learning mode", () => {
    courseAccess.isPreviewMode = true;
    renderWith().render(<CourseChapterLesson lesson={createLesson({ status: "completed" })} />);

    expect(screen.getByRole("img", { name: "Content" })).toBeInTheDocument();
    expect(screen.queryByText("Completed")).not.toBeInTheDocument();
  });
});
