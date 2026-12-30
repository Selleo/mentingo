import { COURSE_PROGRESS_STATUSES } from "@repo/shared";
import { match } from "ts-pattern";

import type { LearningPathCoursePreview } from "../components/learningPaths.types";

export const PATH_COURSE_STATES = {
  COMPLETED: "completed",
  IN_PROGRESS: "inProgress",
  NOT_STARTED: "notStarted",
  LOCKED: "locked",
  /** The viewer is not learning in this path, so no progress is shown. */
  NEUTRAL: "neutral",
} as const;

export type PathCourseState = (typeof PATH_COURSE_STATES)[keyof typeof PATH_COURSE_STATES];

/** The first course the learner can still work on. */
export const findCurrentPathCourse = (courses: LearningPathCoursePreview[]) =>
  courses.find(
    (course) =>
      !course.isLocked &&
      course.progress !== COURSE_PROGRESS_STATUSES.COMPLETED &&
      course.progress !== COURSE_PROGRESS_STATUSES.BLOCKED,
  );

export const isPathCompleted = (courses: LearningPathCoursePreview[]) =>
  courses.length > 0 &&
  courses.every((course) => course.progress === COURSE_PROGRESS_STATUSES.COMPLETED);

export const getPathCourseState = (
  course: LearningPathCoursePreview,
  showProgress: boolean,
): PathCourseState =>
  match({ showProgress, isLocked: course.isLocked, progress: course.progress })
    .with({ showProgress: false }, () => PATH_COURSE_STATES.NEUTRAL)
    .with({ progress: COURSE_PROGRESS_STATUSES.COMPLETED }, () => PATH_COURSE_STATES.COMPLETED)
    .with({ isLocked: true }, () => PATH_COURSE_STATES.LOCKED)
    .with({ progress: COURSE_PROGRESS_STATUSES.BLOCKED }, () => PATH_COURSE_STATES.LOCKED)
    .with({ progress: COURSE_PROGRESS_STATUSES.IN_PROGRESS }, () => PATH_COURSE_STATES.IN_PROGRESS)
    .otherwise(() => PATH_COURSE_STATES.NOT_STARTED);

export const getNextCourseActionKey = (courses: LearningPathCoursePreview[]) =>
  match({
    isCompleted: isPathCompleted(courses),
    isStarted: courses.some(
      ({ progress }) =>
        progress === COURSE_PROGRESS_STATUSES.IN_PROGRESS ||
        progress === COURSE_PROGRESS_STATUSES.COMPLETED,
    ),
  })
    .with({ isCompleted: true }, () => "learningPathsView.hero.review")
    .with({ isStarted: true }, () => "learningPathsView.hero.continue")
    .otherwise(() => "learningPathsView.hero.start");
