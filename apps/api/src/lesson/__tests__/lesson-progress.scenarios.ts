export const LESSON_LEARNERS = {
  ENROLLED_CONTENT_CREATOR: "an enrolled content creator in another author's course",
  ENROLLED_AUTHOR: "the enrolled course author outside learning mode",
  ADMIN: "an admin outside learning mode",
  ADMIN_IN_LEARNING_MODE: "an admin in learning mode",
} as const;

export type LessonLearner = (typeof LESSON_LEARNERS)[keyof typeof LESSON_LEARNERS];

export const LESSON_COMPLETION_CASES = [
  { learner: LESSON_LEARNERS.ENROLLED_CONTENT_CREATOR, expectedCompleted: true },
  { learner: LESSON_LEARNERS.ENROLLED_AUTHOR, expectedCompleted: false },
  { learner: LESSON_LEARNERS.ADMIN, expectedCompleted: false },
  { learner: LESSON_LEARNERS.ADMIN_IN_LEARNING_MODE, expectedCompleted: true },
];

export const LESSON_COMPLETION_REJECTION_KINDS = {
  UNSUBMITTED_QUIZ: "unsubmittedQuiz",
  UNKNOWN_LESSON: "unknownLesson",
  OTHER_TENANT_LESSON: "otherTenantLesson",
} as const;

export type LessonCompletionRejectionKind =
  (typeof LESSON_COMPLETION_REJECTION_KINDS)[keyof typeof LESSON_COMPLETION_REJECTION_KINDS];

export const LESSON_COMPLETION_REJECTIONS = [
  {
    case: "a quiz lesson whose quiz was not submitted",
    kind: LESSON_COMPLETION_REJECTION_KINDS.UNSUBMITTED_QUIZ,
    expectedStatus: 400,
    expectedMessage: "studentLessonView.error.quizNotCompleted",
  },
  {
    case: "a lesson that does not exist",
    kind: LESSON_COMPLETION_REJECTION_KINDS.UNKNOWN_LESSON,
    expectedStatus: 409,
    expectedMessage: "courseRepetition.errors.staleState",
  },
  {
    case: "a lesson of another tenant",
    kind: LESSON_COMPLETION_REJECTION_KINDS.OTHER_TENANT_LESSON,
    expectedStatus: 409,
    expectedMessage: "courseRepetition.errors.staleState",
  },
] as const;
