import type { GetStudentDashboardSummaryResponse } from "~/api/generated-api";

export type StudentDashboardSummary = GetStudentDashboardSummaryResponse["data"];
export type ContinueLearningCourse = StudentDashboardSummary["continueLearningCourses"][number];

export type DashboardCourse = {
  courseId: string;
  title: string;
  thumbnailUrl: string | null;
  path: string;
  isRequired: boolean;
  /** Missing for assigned courses the learner has not started. */
  progress?: number;
};

export const getContinueLearningPath = ({ slug, lesson }: ContinueLearningCourse) =>
  lesson ? `/course/${slug}/lesson/${lesson.id}` : `/course/${slug}`;

/** Started and assigned courses in one list; a course that is both appears once. */
export const getDashboardCourses = ({
  continueLearningCourses,
  requiredCourses,
}: Pick<
  StudentDashboardSummary,
  "continueLearningCourses" | "requiredCourses"
>): DashboardCourse[] => {
  const requiredIds = new Set(requiredCourses.map(({ courseId }) => courseId));
  const startedIds = new Set(continueLearningCourses.map(({ courseId }) => courseId));

  return [
    ...continueLearningCourses.map((course) => ({
      courseId: course.courseId,
      title: course.title,
      thumbnailUrl: course.thumbnailUrl,
      path: getContinueLearningPath(course),
      isRequired: requiredIds.has(course.courseId),
      progress: course.progressPercentage,
    })),
    ...requiredCourses
      .filter(({ courseId }) => !startedIds.has(courseId))
      .map(({ courseId, title, thumbnailUrl, slug }) => ({
        courseId,
        title,
        thumbnailUrl,
        path: `/course/${slug}`,
        isRequired: true,
      })),
  ];
};
