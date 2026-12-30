import { screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { makeChapter, makeCourse, makeLesson } from "./courseTestFactories";
import { LessonSidebar } from "./LessonSidebar";

import type { Course } from "./courseTestFactories";

const courseAccessState = { isCourseStudentModeActive: false, isPreviewMode: false };

vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => courseAccessState,
}));

vi.mock("~/hooks/useLessonsSequence", () => ({
  useLessonsSequence: () => ({ sequenceEnabled: false, isLoading: false }),
}));

const renderSidebar = (course: Course, lessonId: string) =>
  renderWith().render(
    <MemoryRouter>
      <LessonSidebar course={course} lessonId={lessonId} />
    </MemoryRouter>,
  );

describe("LessonSidebar", () => {
  it("exposes each lesson status as text and marks the current lesson with aria-current", () => {
    const course = makeCourse({
      chapters: [
        makeChapter({
          lessons: [
            makeLesson({ id: "lesson-1", title: "Intro", status: "completed" }),
            makeLesson({ id: "lesson-2", title: "Practice", status: "in_progress" }),
            makeLesson({ id: "lesson-3", title: "Wrap up", status: "not_started" }),
            makeLesson({ id: "lesson-4", title: "Final quiz", type: "quiz", status: "failed" }),
          ],
        }),
      ],
    });

    renderSidebar(course, "lesson-2");

    const lessonItem = (id: string) =>
      screen.getByTestId(LEARNING_HANDLES.lessonSidebarLessonItem(id));

    expect(within(lessonItem("lesson-1")).getByText("Completed")).toBeInTheDocument();
    expect(within(lessonItem("lesson-2")).getByText("In Progress")).toBeInTheDocument();
    expect(within(lessonItem("lesson-3")).getByText("Not Started")).toBeInTheDocument();
    expect(within(lessonItem("lesson-4")).getByText("Failed")).toBeInTheDocument();

    const currentLesson = screen.getByRole("link", { current: "page" });

    expect(within(currentLesson).getByText("Practice")).toBeInTheDocument();
  });

  it("shows the legend, the numbered chapter with its lesson count, and lesson meta", () => {
    const course = makeCourse({
      chapters: [
        makeChapter({
          title: "Basics",
          displayOrder: 3,
          completedLessonCount: 1,
          lessons: [
            makeLesson({
              id: "lesson-1",
              title: "Intro",
              status: "completed",
              estimatedDurationSeconds: 7 * 60,
            }),
            makeLesson({
              id: "lesson-2",
              title: "Check",
              type: "quiz",
              status: "not_started",
              quizQuestionCount: 6,
              estimatedDurationSeconds: 10 * 60,
            }),
          ],
        }),
      ],
    });

    renderSidebar(course, "lesson-1");

    expect(screen.getByText("To do")).toBeInTheDocument();
    expect(screen.getByText("Locked")).toBeInTheDocument();
    expect(screen.getByText("3. Basics")).toBeInTheDocument();
    expect(screen.getByText("1/2 lessons")).toBeInTheDocument();

    const chapterTrigger = screen.getByRole("button", { name: /3\. Basics/ });

    expect(chapterTrigger.querySelector("svg[data-progress='50']")).toBeInTheDocument();

    const introLesson = screen.getByTestId(LEARNING_HANDLES.lessonSidebarLessonItem("lesson-1"));
    const quizLesson = screen.getByTestId(LEARNING_HANDLES.lessonSidebarLessonItem("lesson-2"));

    expect(within(introLesson).getByText("7 min")).toBeInTheDocument();
    expect(within(quizLesson).getByText("6 questions")).toBeInTheDocument();
    expect(within(quizLesson).queryByText("10 min")).not.toBeInTheDocument();
    expect(
      within(quizLesson).getByTestId(LEARNING_HANDLES.lessonSidebarTypeIcon("lesson-2")),
    ).toBeInTheDocument();
  });

  it("marks a blocked lesson as locked and does not link to it", () => {
    const course = makeCourse({
      chapters: [
        makeChapter({
          lessons: [
            makeLesson({ id: "lesson-1", title: "Intro", status: "completed" }),
            makeLesson({ id: "lesson-2", title: "Locked one", status: "blocked" }),
          ],
        }),
      ],
    });

    renderSidebar(course, "lesson-1");

    const lockedLesson = screen.getByTestId(LEARNING_HANDLES.lessonSidebarLessonItem("lesson-2"));

    expect(
      within(lockedLesson).getByTestId(LEARNING_HANDLES.lessonSidebarBlockedIndicator("lesson-2")),
    ).toHaveTextContent("Blocked");
    expect(lockedLesson).not.toHaveAttribute("href", expect.stringContaining("lesson-2"));
  });
});
