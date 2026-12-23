import { LESSON_TYPES } from "@repo/shared";

export const CONTENT_AND_QUIZ_LESSONS = [[LESSON_TYPES.CONTENT, LESSON_TYPES.QUIZ]];

export const QUIZ_TIME_LIMIT_MINUTES = 10;

export const QUIZ_COOLDOWN_HOURS = 24;

export const SHUFFLED_OPTION_COUNT = 8;

export const ATTEMPT_COUNT_CASES = [
  {
    title: "continues the attempt count of an unchanged quiz",
    quizChanged: false,
    expectedAttemptNumbers: [1, 2],
  },
  {
    title: "starts the attempt count of a changed quiz over",
    quizChanged: true,
    expectedAttemptNumbers: [1, 1],
  },
];

export const COOLDOWN_CASES = [
  {
    title: "still refuses a retake while the cooldown from before the switch lasts",
    hoursSinceLastAttempt: QUIZ_COOLDOWN_HOURS - 1,
    expectedStatus: 409,
  },
  {
    title: "allows a retake once the cooldown from before the switch has passed",
    hoursSinceLastAttempt: QUIZ_COOLDOWN_HOURS + 1,
    expectedStatus: 200,
  },
];

export const RUN_EXITS = {
  SWITCHED_VERSION: "switched_version",
  REPEATED_COURSE: "repeated_course",
} as const;

export const ABANDONED_ATTEMPT_CASES = [
  { title: "the learner switched to a newer version", runExit: RUN_EXITS.SWITCHED_VERSION },
  { title: "the learner repeated the course", runExit: RUN_EXITS.REPEATED_COURSE },
];
