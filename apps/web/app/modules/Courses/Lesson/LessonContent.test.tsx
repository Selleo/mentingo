import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import testI18n from "~/utils/mocks/i18next.mock";
import { renderWith } from "~/utils/testUtils";

import { LessonContent } from "./LessonContent";
import { makeCourse, makeLesson } from "./testFactories";

import type { GetCourseResponse, GetLessonByIdResponse } from "~/api/generated-api";

vi.mock("~/api/mutations", () => ({
  useMarkLessonAsCompleted: () => ({ mutate: vi.fn() }),
}));
vi.mock("~/api/queries", () => ({ useCurrentUser: () => ({ data: { id: "admin-1" } }) }));
const courseAccess = vi.hoisted(() => ({
  isAdminExperience: false,
  isPreviewMode: true,
  isEffectiveStudentExperience: false,
}));

vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => courseAccess,
}));
vi.mock("~/hooks/useLessonsSequence", () => ({
  useLessonsSequence: () => ({ sequenceEnabled: false }),
}));
vi.mock("./LessonContentRenderer", () => ({
  LessonContentRenderer: () => <p>Learner results</p>,
}));
vi.mock("./LessonVideoProgressStrip", () => ({ LessonVideoProgressStrip: () => null }));
vi.mock("./RequiredVideoLeaveGuard", () => ({ RequiredVideoLeaveGuard: () => null }));
vi.mock("~/components/VideoPlayer/Video", () => ({
  pauseAllLessonVideos: vi.fn(),
  resumeLessonVideo: vi.fn(),
}));
vi.mock("./CoursePreviewNotice", () => ({
  CoursePreviewNotice: () => <aside>Enroll or enable learning mode</aside>,
}));

// The application language store can initialize the shared i18next instance before these assertions.
beforeEach(async () => {
  await testI18n.changeLanguage("en");
});

describe("lesson content in statistics", () => {
  it.each(["ai_mentor", "quiz"] as const)(
    "shows %s results without the preview enrollment banner",
    (type) => {
      renderWith({ withQuery: true }).render(
        <LessonContent
          lesson={
            { id: "lesson-1", title: "Lesson results", type } as GetLessonByIdResponse["data"]
          }
          course={
            {
              id: "course-1",
              chapters: [{ lessons: [{ id: "lesson-1" }] }],
            } as GetCourseResponse["data"]
          }
          hideControls
          handlePrevious={vi.fn()}
          handleNext={vi.fn()}
          isFirstLesson
          isLastLesson
          lessonLoading={false}
        />,
      );
      expect(screen.getByText("Learner results")).toBeInTheDocument();
      expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
      expect(screen.queryByText("Enroll or enable learning mode")).not.toBeInTheDocument();
    },
  );
});

const twoLessonCourse = () =>
  makeCourse({
    chapters: [
      {
        id: "chapter-1",
        title: "Chapter",
        lessonCount: 3,
        displayOrder: 3,
        lessons: [
          {
            id: "lesson-0",
            title: "Warm up",
            type: "content",
            displayOrder: 1,
            status: "completed",
            quizQuestionCount: null,
          },
          {
            id: "lesson-1",
            title: "Lesson",
            type: "content",
            displayOrder: 2,
            status: "in_progress",
            quizQuestionCount: null,
            estimatedDurationSeconds: 420,
          },
          {
            id: "lesson-2",
            title: "Wrap up",
            type: "content",
            displayOrder: 3,
            status: "not_started",
            quizQuestionCount: null,
          },
        ],
      },
    ] as GetCourseResponse["data"]["chapters"],
  });

const renderNavigation = (overrides: Partial<Parameters<typeof LessonContent>[0]> = {}) =>
  renderWith({ withQuery: true }).render(
    <LessonContent
      lesson={makeLesson()}
      course={twoLessonCourse()}
      handlePrevious={vi.fn()}
      handleNext={vi.fn()}
      isFirstLesson={false}
      isLastLesson={false}
      lessonLoading={false}
      {...overrides}
    />,
  );

describe("inline authoring availability", () => {
  beforeEach(() => {
    courseAccess.isAdminExperience = true;
  });

  afterEach(() => {
    courseAccess.isAdminExperience = false;
  });

  it.each([{ originType: "exported", isContentReadonly: true }, { courseType: "scorm" }] as const)(
    "uses the viewer for a course without editable curriculum (%o)",
    (course) => {
      renderNavigation({ course: { ...twoLessonCourse(), ...course } });
      expect(screen.getByText("Learner results")).toBeInTheDocument();
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    },
  );
});

describe("lesson kicker", () => {
  it("shows the chapter, the lesson position in the chapter and the duration", () => {
    renderNavigation();

    expect(screen.getByTestId("lesson-kicker")).toHaveTextContent(
      "Chapter 3 · Lesson 2 of 3 · 7 min",
    );
  });
});

describe("lesson navigation controls", () => {
  it("labels the buttons as the previous and next lesson", () => {
    renderNavigation();

    expect(screen.getByRole("button", { name: "Previous lesson" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next lesson" })).toBeInTheDocument();
  });

  it("labels the return to the course on the last lesson", () => {
    renderNavigation({ isLastLesson: true });
    expect(screen.getByRole("button", { name: "Go back to course" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next lesson" })).not.toBeInTheDocument();
  });

  it("moves to the previous and next lesson when the buttons are clicked", async () => {
    const user = userEvent.setup();
    const handlePrevious = vi.fn();
    const handleNext = vi.fn();

    renderNavigation({ handlePrevious, handleNext });

    await user.click(screen.getByRole("button", { name: "Previous lesson" }));
    expect(handlePrevious).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Next lesson" }));
    expect(handleNext).toHaveBeenCalledTimes(1);
  });

  it("hides the previous button on the first lesson", () => {
    renderNavigation({ isFirstLesson: true });

    expect(screen.queryByRole("button", { name: "Previous lesson" })).not.toBeInTheDocument();
  });

  it("shows the next button as outline in a quiz that is not passed yet", () => {
    renderNavigation({ lesson: makeLesson({ type: "quiz", isQuizPassed: false }) });

    expect(screen.getByRole("button", { name: "Next lesson" })).toHaveClass("border-brand");
  });

  it("shows the next button as primary once the quiz is passed", () => {
    renderNavigation({ lesson: makeLesson({ type: "quiz", isQuizPassed: true }) });

    expect(screen.getByRole("button", { name: "Next lesson" })).toHaveClass("bg-brand");
  });

  it("shows no navigation when controls are hidden", () => {
    renderNavigation({ hideControls: true });

    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
});

describe("lesson completion note", () => {
  beforeEach(() => {
    courseAccess.isPreviewMode = false;
    courseAccess.isEffectiveStudentExperience = true;
  });
  afterEach(() => {
    courseAccess.isPreviewMode = true;
    courseAccess.isEffectiveStudentExperience = false;
  });

  it("says a plain text lesson completes once it is opened", () => {
    renderNavigation({ lesson: makeLesson({ lessonCompleted: false }) });

    expect(screen.getByTestId("lesson-completion-note")).toHaveTextContent(
      "This lesson is completed automatically once you open it.",
    );
  });

  it("asks to watch the video to the end in a video lesson", () => {
    renderNavigation({ lesson: makeLesson({ lessonCompleted: false, hasVideo: true }) });

    expect(screen.getByTestId("lesson-completion-note")).toHaveTextContent(
      "once you watch the video to the end",
    );
  });

  it("shows no note once the lesson is completed", () => {
    renderNavigation({ lesson: makeLesson({ lessonCompleted: true }) });

    expect(screen.queryByTestId("lesson-completion-note")).not.toBeInTheDocument();
  });

  it("shows no note for a quiz", () => {
    renderNavigation({ lesson: makeLesson({ type: "quiz" }) });

    expect(screen.queryByTestId("lesson-completion-note")).not.toBeInTheDocument();
  });
});

describe("lesson heading", () => {
  const onTitleFocused = vi.fn();

  beforeEach(() => onTitleFocused.mockClear());
  const renderLessonContent = (focusTitleOnMount?: boolean) =>
    renderWith({ withQuery: true }).render(
      <LessonContent
        lesson={makeLesson({ title: "Lesson heading" })}
        course={makeCourse()}
        focusTitleOnMount={focusTitleOnMount}
        onTitleFocused={onTitleFocused}
        handlePrevious={vi.fn()}
        handleNext={vi.fn()}
        isFirstLesson={false}
        isLastLesson={false}
        lessonLoading={false}
      />,
    );

  it("renders the lesson title as the level-one heading without stealing focus on first load", () => {
    renderLessonContent();

    expect(screen.getByRole("heading", { level: 1, name: "Lesson heading" })).not.toHaveFocus();
    expect(onTitleFocused).not.toHaveBeenCalled();
  });

  it("moves focus to the lesson heading after navigating to another lesson", () => {
    renderLessonContent(true);

    expect(screen.getByRole("heading", { level: 1, name: "Lesson heading" })).toHaveFocus();
    expect(onTitleFocused).toHaveBeenCalled();
  });
});
