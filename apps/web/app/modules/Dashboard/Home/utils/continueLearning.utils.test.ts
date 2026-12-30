import { describe, expect, it } from "vitest";

import { getDashboardCourses } from "./continueLearning.utils";

const startedCourse = {
  courseId: "started",
  slug: "started",
  title: "Started",
  thumbnailUrl: null,
  completedChapterCount: 1,
  courseChapterCount: 4,
  progressPercentage: 25,
  lesson: { id: "lesson-1", title: "Lesson" },
};
const requiredCourse = {
  courseId: "required",
  slug: "required",
  title: "Required",
  thumbnailUrl: null,
  dueDate: null,
  urgency: "noDeadline" as const,
};

describe("getDashboardCourses", () => {
  it("lists a course that is both started and required once, with its progress", () => {
    const courses = getDashboardCourses({
      continueLearningCourses: [startedCourse],
      requiredCourses: [{ ...requiredCourse, courseId: "started" }, requiredCourse],
    });

    expect(courses).toEqual([
      expect.objectContaining({
        courseId: "started",
        path: "/course/started/lesson/lesson-1",
        isRequired: true,
        progress: 25,
      }),
      expect.objectContaining({
        courseId: "required",
        path: "/course/required",
        isRequired: true,
      }),
    ]);
    expect(courses[1]).not.toHaveProperty("progress");
  });
});
