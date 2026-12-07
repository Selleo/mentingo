import { LESSON_TYPES } from "@repo/shared";

import { STUDENT_LESSON_PROGRESS_MESSAGE_KEYS } from "src/studentLessonProgress/studentLessonProgress.type";

export const LESSON_PROGRESS_CHANGED_EVENT_TYPE = "LessonProgressChangedEvent";

export const LEARNER_LESSON_STATES = {
  NOT_STARTED: "not started",
  STARTED: "started",
  COMPLETED: "completed",
} as const;

export const LESSON_REOPENING_CASES = [
  {
    lessonState: LEARNER_LESSON_STATES.NOT_STARTED,
    resetStarted: false,
    expectedMessageKey: null,
    expectedLessonProgress: null,
    expectedChangedEventCount: 0,
  },
  {
    lessonState: LEARNER_LESSON_STATES.NOT_STARTED,
    resetStarted: true,
    expectedMessageKey: null,
    expectedLessonProgress: null,
    expectedChangedEventCount: 0,
  },
  {
    lessonState: LEARNER_LESSON_STATES.STARTED,
    resetStarted: false,
    expectedMessageKey: null,
    expectedLessonProgress: { isStarted: true, isCompleted: false },
    expectedChangedEventCount: 0,
  },
  {
    lessonState: LEARNER_LESSON_STATES.STARTED,
    resetStarted: true,
    expectedMessageKey: STUDENT_LESSON_PROGRESS_MESSAGE_KEYS.LESSON_PROGRESS_RESET,
    expectedLessonProgress: { isStarted: false, isCompleted: false },
    expectedChangedEventCount: 1,
  },
  {
    lessonState: LEARNER_LESSON_STATES.COMPLETED,
    resetStarted: false,
    expectedMessageKey: STUDENT_LESSON_PROGRESS_MESSAGE_KEYS.LESSON_PROGRESS_UPDATED,
    expectedLessonProgress: { isStarted: true, isCompleted: false },
    expectedChangedEventCount: 1,
  },
  {
    lessonState: LEARNER_LESSON_STATES.COMPLETED,
    resetStarted: true,
    expectedMessageKey: STUDENT_LESSON_PROGRESS_MESSAGE_KEYS.LESSON_PROGRESS_RESET,
    expectedLessonProgress: { isStarted: false, isCompleted: false },
    expectedChangedEventCount: 1,
  },
];

export const LESSON_START_CASES = [
  { lessonType: LESSON_TYPES.CONTENT, expectedIsStarted: true },
  { lessonType: LESSON_TYPES.QUIZ, expectedIsStarted: true },
  { lessonType: LESSON_TYPES.AI_MENTOR, expectedIsStarted: true },
  { lessonType: LESSON_TYPES.EMBED, expectedIsStarted: false },
  { lessonType: LESSON_TYPES.SCORM, expectedIsStarted: false },
];
