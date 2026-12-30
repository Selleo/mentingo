export const COURSE_LEARNING_STATE_KINDS = {
  CURRENT: "current",
  REPETITION: "repetition",
  CLOSED: "closed",
} as const;

export type CourseLearningStateKind =
  (typeof COURSE_LEARNING_STATE_KINDS)[keyof typeof COURSE_LEARNING_STATE_KINDS];

/** Why a learner's run through a course version stopped being their run. */
export const COURSE_LEARNING_STATE_CLOSE_REASONS = {
  SWITCHED_VERSION: "switched_version",
  REPLACED_BY_REPETITION: "replaced_by_repetition",
} as const;

export type CourseLearningStateCloseReason =
  (typeof COURSE_LEARNING_STATE_CLOSE_REASONS)[keyof typeof COURSE_LEARNING_STATE_CLOSE_REASONS];

export const COURSE_LEARNING_STATE_HEADER = "x-course-learning-state-id";
