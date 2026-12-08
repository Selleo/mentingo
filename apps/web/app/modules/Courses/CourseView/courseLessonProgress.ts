import type { GetCourseResponse } from "~/api/generated-api";

type CourseChapters = Pick<GetCourseResponse["data"], "chapters">;

/** Learner's lesson progress across all chapters, shared by every course progress display. */
export const getCourseLessonProgress = ({ chapters }: CourseChapters) => {
  const lessonCount = chapters.reduce((total, chapter) => total + (chapter.lessonCount ?? 0), 0);
  const completedLessonCount = chapters.reduce(
    (total, chapter) => total + (chapter.completedLessonCount ?? 0),
    0,
  );

  return { completedLessonCount, lessonCount };
};

export const getProgressPercentage = (completedCount: number, totalCount: number) =>
  totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0;
