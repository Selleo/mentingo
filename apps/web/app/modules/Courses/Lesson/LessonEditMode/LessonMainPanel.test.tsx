import { COURSE_ORIGIN_TYPES } from "@repo/shared";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";

import { LessonType } from "~/modules/Admin/EditCourse/EditCourse.types";
import { renderWith } from "~/utils/testUtils";

import { LESSON_EDIT_MODE_HANDLES } from "../../../../../e2e/data/learning/handles";

import { LessonMainPanel } from "./LessonMainPanel";

import type { GetCourseResponse, GetLessonByIdResponse } from "~/api/generated-api";

const courseAccess = { isAdminExperience: true };

vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => courseAccess,
}));
vi.mock("./InlineLessonEditor", () => ({
  InlineLessonEditor: () => <div data-testid="inline-lesson-editor" />,
}));

const createCourse = (originType: string = COURSE_ORIGIN_TYPES.REGULAR) =>
  ({ id: "course-1", originType }) as GetCourseResponse["data"];

const createLesson = (type: string = LessonType.CONTENT) =>
  ({ id: "lesson-1", type, title: "Lesson" }) as GetLessonByIdResponse["data"];

const renderPanel = ({
  course = createCourse(),
  lesson = createLesson(),
}: { course?: GetCourseResponse["data"]; lesson?: GetLessonByIdResponse["data"] } = {}) =>
  renderWith().render(
    <LessonMainPanel course={course} lesson={lesson} chapterNumber={1} chapterTitle="Chapter 1">
      <div data-testid="learner-lesson-view" />
    </LessonMainPanel>,
  );

describe("LessonMainPanel", () => {
  beforeEach(() => {
    courseAccess.isAdminExperience = true;
  });

  it("lets course editors switch a content lesson into inline edit mode", async () => {
    const user = userEvent.setup();
    renderPanel();

    expect(screen.getByTestId("learner-lesson-view")).toBeInTheDocument();

    await user.click(screen.getByTestId(LESSON_EDIT_MODE_HANDLES.EDIT_CONTENT_BUTTON));

    expect(screen.getByTestId("inline-lesson-editor")).toBeInTheDocument();
    expect(screen.queryByTestId("learner-lesson-view")).not.toBeInTheDocument();
  });

  it("hides inline editing in learning mode or without edit rights", () => {
    courseAccess.isAdminExperience = false;
    renderPanel();

    expect(screen.queryByTestId(LESSON_EDIT_MODE_HANDLES.EDIT_CONTENT_BUTTON)).toBeNull();
    expect(screen.getByTestId("learner-lesson-view")).toBeInTheDocument();
  });

  it.each([LessonType.QUIZ, LessonType.EMBED])("hides inline editing for %s lessons", (type) => {
    renderPanel({ lesson: createLesson(type) });

    expect(screen.queryByTestId(LESSON_EDIT_MODE_HANDLES.EDIT_CONTENT_BUTTON)).toBeNull();
  });

  it("hides inline editing for courses exported from a master course", () => {
    renderPanel({ course: createCourse(COURSE_ORIGIN_TYPES.EXPORTED) });

    expect(screen.queryByTestId(LESSON_EDIT_MODE_HANDLES.EDIT_CONTENT_BUTTON)).toBeNull();
  });
});
