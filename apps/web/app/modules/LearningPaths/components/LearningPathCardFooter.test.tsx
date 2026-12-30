import { COURSE_PROGRESS_STATUSES } from "@repo/shared";
import { screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { renderWith } from "~/utils/testUtils";

import { LearningPathCardFooter } from "./LearningPathCardFooter";

import type { LearningPathCoursePreview } from "./learningPaths.types";
import type { ComponentProps } from "react";

const buildCourse = (
  courseId: string,
  progress: LearningPathCoursePreview["progress"],
): LearningPathCoursePreview => ({
  id: `path-${courseId}`,
  learningPathId: "learning-path-1",
  courseId,
  displayOrder: 0,
  title: courseId,
  description: "",
  thumbnailUrl: null,
  courseChapterCount: 1,
  progress,
  isLocked: false,
  completedAt: null,
});

const renderFooter = (props: Partial<ComponentProps<typeof LearningPathCardFooter>>) =>
  renderWith().render(
    <MemoryRouter>
      <LearningPathCardFooter
        learningPath={{ isEnrolled: false, courses: [] }}
        isPending={false}
        {...props}
      />
    </MemoryRouter>,
  );

describe("LearningPathCardFooter", () => {
  it("shows the enroll button when self-enrollment is available", () => {
    renderFooter({ onEnrollCurrentUser: async () => {} });

    expect(screen.getByRole("button", { name: /enroll/i })).toBeInTheDocument();
  });

  it("hides the enroll button when self-enrollment is unavailable", () => {
    renderFooter({});

    expect(screen.queryByRole("button", { name: /enroll/i })).not.toBeInTheDocument();
  });

  it("continues with the next unfinished course", () => {
    renderFooter({
      onEnrollCurrentUser: async () => {},
      learningPath: {
        isEnrolled: true,
        courses: [
          buildCourse("course-1", COURSE_PROGRESS_STATUSES.COMPLETED),
          buildCourse("course-2", COURSE_PROGRESS_STATUSES.NOT_STARTED),
        ],
      },
    });

    expect(screen.getByRole("link", { name: "Continue path" })).toHaveAttribute(
      "href",
      "/course/course-2",
    );
    expect(screen.queryByRole("button", { name: /enroll/i })).not.toBeInTheDocument();
  });
});
