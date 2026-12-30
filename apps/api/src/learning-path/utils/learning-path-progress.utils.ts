import { LEARNING_PATH_PROGRESS_STATUSES } from "@repo/shared";
import { match } from "ts-pattern";

import { PROGRESS_STATUSES, type ProgressStatus } from "src/utils/types/progress.type";

import type { LearningPathCourseDetailSchema } from "../learning-path.schema";
import type {
  LearningPathCourseProgressRow,
  LearningPathProgressState,
} from "../learning-path.types";

export function buildLearningPathProgressSummary(progressState: LearningPathProgressState) {
  const completedCourseCount = progressState.studentCourseProgressRows.filter(
    (row) => row.completedAt !== null,
  ).length;
  const totalCourseCount = progressState.courses.length;

  const progress = match({
    courseCount: totalCourseCount,
    completedCourseCount,
  })
    .with({ courseCount: 0 }, () => LEARNING_PATH_PROGRESS_STATUSES.NOT_STARTED)
    .with({ completedCourseCount: 0 }, () => LEARNING_PATH_PROGRESS_STATUSES.NOT_STARTED)
    .with({ courseCount: completedCourseCount }, () => LEARNING_PATH_PROGRESS_STATUSES.COMPLETED)
    .otherwise(() => LEARNING_PATH_PROGRESS_STATUSES.IN_PROGRESS);

  return {
    progress,
    progressValue: totalCourseCount
      ? Math.round((completedCourseCount / totalCourseCount) * 100)
      : 0,
    completedCourseCount,
    totalCourseCount,
  };
}

export function buildLearningPathCourseDetail(
  courses: LearningPathProgressState["courses"],
  studentCourseProgressRows: LearningPathProgressState["studentCourseProgressRows"],
  isPathEnrolled: boolean,
  sequenceEnabled: boolean,
): LearningPathCourseDetailSchema[] {
  const progressByCourseId = new Map<string, LearningPathCourseProgressRow>(
    studentCourseProgressRows.map((row) => [row.courseId, row]),
  );

  let lockNextCourse = false;

  return courses.map((course) => {
    const courseProgress = progressByCourseId.get(course.courseId);

    const isCompleted = courseProgress?.completedAt != null;
    const isLocked = isPathEnrolled && sequenceEnabled && lockNextCourse;
    const progress = resolveCourseDetailProgress(courseProgress, isCompleted, isLocked);

    lockNextCourse = isPathEnrolled && sequenceEnabled ? lockNextCourse || !isCompleted : false;

    return {
      ...course,
      progress,
      isLocked,
      completedAt: courseProgress?.completedAt ?? null,
    };
  });
}

export function resolveCourseDetailProgress(
  courseProgress: LearningPathCourseProgressRow | undefined,
  isCompleted: boolean,
  isLocked: boolean,
): ProgressStatus {
  return match({
    isLocked,
    isCompleted,
    progress: courseProgress?.progress,
  })
    .with({ isLocked: true }, () => PROGRESS_STATUSES.BLOCKED)
    .with({ isCompleted: true }, () => PROGRESS_STATUSES.COMPLETED)
    .with({ progress: PROGRESS_STATUSES.IN_PROGRESS }, () => PROGRESS_STATUSES.IN_PROGRESS)
    .with({ progress: PROGRESS_STATUSES.BLOCKED }, () => PROGRESS_STATUSES.BLOCKED)
    .otherwise(() => PROGRESS_STATUSES.NOT_STARTED);
}
