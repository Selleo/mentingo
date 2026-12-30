import { COURSE_PROGRESS_STATUSES } from "@repo/shared";
import { fireEvent, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { renderWith } from "~/utils/testUtils";

import { LEARNING_PATH_TRAIL_HANDLES } from "../../../../e2e/data/learning-paths/handles";

import { LearningPathCourseList } from "./LearningPathCourseList";

import type { LearningPathCoursePreview } from "./learningPaths.types";
import type { ComponentProps } from "react";

const buildCourse = (
  position: number,
  overrides: Partial<LearningPathCoursePreview> = {},
): LearningPathCoursePreview => ({
  id: `learning-path-course-${position}`,
  learningPathId: "learning-path-1",
  courseId: `course-${position}`,
  displayOrder: position,
  title: `Course ${position}`,
  description: "Course description",
  thumbnailUrl: null,
  courseChapterCount: 1,
  progress: COURSE_PROGRESS_STATUSES.NOT_STARTED,
  isLocked: false,
  completedAt: null,
  ...overrides,
});

const buildCourses = (count: number) =>
  Array.from({ length: count }, (_, index) => buildCourse(index + 1));

const renderCourseList = (props: Partial<ComponentProps<typeof LearningPathCourseList>>) =>
  renderWith().render(
    <MemoryRouter>
      <LearningPathCourseList
        courses={[]}
        availableCourseOptions={[]}
        canManage={false}
        canOpenCourses
        showProgress={false}
        isPending={false}
        onAddCourses={async () => {}}
        onReorderCourses={async () => {}}
        onRemoveCourse={async () => {}}
        {...props}
      />
    </MemoryRouter>,
  );

describe("LearningPathCourseList", () => {
  it("keeps a locked course closed for learners", () => {
    renderCourseList({ courses: [buildCourse(1, { isLocked: true })], showProgress: true });

    expect(screen.getByText("Locked")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("marks the first unfinished course as the current one", () => {
    renderCourseList({
      courses: [
        buildCourse(1, { progress: COURSE_PROGRESS_STATUSES.COMPLETED }),
        buildCourse(2),
        buildCourse(3, { isLocked: true }),
      ],
      showProgress: true,
    });

    const isCurrent = (courseId: string) =>
      screen.getByTestId(LEARNING_PATH_TRAIL_HANDLES.stop(courseId)).dataset.current;

    expect(["course-1", "course-2", "course-3"].map(isCurrent)).toEqual(["false", "true", "false"]);
  });

  it("hides course progress for the Group Manager view", () => {
    renderCourseList({ courses: [buildCourse(1, { isLocked: true })] });

    expect(screen.queryByText("Locked")).not.toBeInTheDocument();
  });

  it("shows the first courses of a long path and the rest on demand", () => {
    renderCourseList({ courses: buildCourses(7) });

    expect(screen.queryByText("Course 6")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show all (7)" }));
    expect(screen.getByText("Course 7")).toBeInTheDocument();
  });

  it("lets only managers remove courses", () => {
    const onRemoveCourse = vi.fn(async () => {});
    renderCourseList({ courses: buildCourses(2), canManage: true, onRemoveCourse });

    const secondCourse = screen.getByTestId(LEARNING_PATH_TRAIL_HANDLES.stop("course-2"));
    fireEvent.click(within(secondCourse).getByRole("button", { name: "Delete course" }));

    expect(onRemoveCourse).toHaveBeenCalledWith("course-2");
  });
});
