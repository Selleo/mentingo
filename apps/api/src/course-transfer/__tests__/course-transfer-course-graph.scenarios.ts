import { LESSON_TYPES, SUPPORTED_LANGUAGES } from "@repo/shared";

export const SOURCE_CHAPTERS = {
  BASICS: { title: "Getting started", displayOrder: 1 },
  PRACTICE: { title: "Practice", displayOrder: 2 },
  ADDED_AFTER_SHARING: { title: "Bonus material", displayOrder: 3 },
} as const;

export const SOURCE_LESSONS = {
  WELCOME: {
    title: { [SUPPORTED_LANGUAGES.EN]: "Welcome" },
    type: LESSON_TYPES.CONTENT,
    displayOrder: 1,
  },
  CHECK_IN_QUIZ: {
    title: { [SUPPORTED_LANGUAGES.EN]: "Check-in quiz" },
    type: LESSON_TYPES.QUIZ,
    displayOrder: 2,
    thresholdScore: 50,
  },
  INTERACTIVE_MODULE: {
    title: { [SUPPORTED_LANGUAGES.EN]: "Interactive module" },
    type: LESSON_TYPES.SCORM,
    displayOrder: 1,
  },
  BONUS_READING: {
    title: { [SUPPORTED_LANGUAGES.EN]: "Bonus reading" },
    type: LESSON_TYPES.CONTENT,
    displayOrder: 1,
  },
} as const;

export const SOURCE_CHOICE_QUESTION = {
  title: "Which planet is closest to the sun?",
  options: [
    { label: "Mercury", isCorrect: true },
    { label: "Venus", isCorrect: false },
    { label: "Mars", isCorrect: false },
  ],
};

export const SOURCE_OPEN_TEXT_QUESTION = { title: "Explain why", displayOrder: 2 };

export const SOURCE_SCORM_SCOS = [
  { identifier: "intro-sco", title: "Introduction", displayOrder: 1 },
  { identifier: "exercise-sco", title: "Exercise", displayOrder: 2 },
];

export const REMOVED_SOURCE_ENTITIES = {
  CHAPTER: "chapter",
  QUESTION: "question",
  SCORM_SCO: "SCORM SCO",
} as const;

export type RemovedSourceEntity =
  (typeof REMOVED_SOURCE_ENTITIES)[keyof typeof REMOVED_SOURCE_ENTITIES];

export const REMOVED_SOURCE_ENTITY_CASES = Object.values(REMOVED_SOURCE_ENTITIES).map(
  (removedEntity) => ({ removedEntity }),
);
