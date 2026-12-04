export const LEARNER_COURSE_PROGRESS = {
  COMPLETED: "completed the course",
  IN_PROGRESS: "has not completed the course",
} as const;

export const REPEAT_ENDPOINT_CASES = [
  {
    learnerProgress: LEARNER_COURSE_PROGRESS.COMPLETED,
    expectedStatus: 201,
    expectedBody: {
      data: { enabled: true, repetition: { completedAt: null, finishedChapterCount: 0 } },
    },
  },
  {
    learnerProgress: LEARNER_COURSE_PROGRESS.IN_PROGRESS,
    expectedStatus: 400,
    expectedBody: { message: "courseRepetition.errors.unavailable" },
  },
];
