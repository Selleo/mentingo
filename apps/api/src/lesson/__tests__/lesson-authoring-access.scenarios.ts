import { ASSESSMENT_QUESTION_TYPES, LESSON_TYPES } from "@repo/shared";

export const AUTHORING_ACTORS = {
  COURSE_AUTHOR: "the course author",
  ADMIN: "an admin who does not own the course",
  OTHER_CONTENT_CREATOR: "a content creator who does not own the course",
  STUDENT: "a student",
} as const;

export type AuthoringActor = (typeof AUTHORING_ACTORS)[keyof typeof AUTHORING_ACTORS];

export const AUTHORING_OPERATIONS = {
  CREATE_CONTENT_LESSON: "create a content lesson",
  CREATE_EMBED_LESSON: "create an embed lesson",
  CREATE_QUIZ_LESSON: "create a quiz lesson",
  UPDATE_LESSON: "update a lesson",
  UPDATE_EMBED_LESSON: "update an embed lesson",
  UPDATE_QUIZ_LESSON: "update a quiz lesson",
  REORDER_LESSON: "reorder a lesson",
  DELETE_LESSON: "delete a lesson",
  CLEAR_AI_MENTOR_AVATAR: "clear an AI mentor avatar",
} as const;

/** `seededLessonCount` is how many lessons the operation seeds in the author's chapter. */
export const AUTHORING_OPERATION_CASES = [
  {
    operation: AUTHORING_OPERATIONS.CREATE_CONTENT_LESSON,
    successStatus: 201,
    seededLessonCount: 0,
  },
  { operation: AUTHORING_OPERATIONS.CREATE_EMBED_LESSON, successStatus: 201, seededLessonCount: 0 },
  { operation: AUTHORING_OPERATIONS.CREATE_QUIZ_LESSON, successStatus: 201, seededLessonCount: 0 },
  { operation: AUTHORING_OPERATIONS.UPDATE_LESSON, successStatus: 200, seededLessonCount: 1 },
  { operation: AUTHORING_OPERATIONS.UPDATE_EMBED_LESSON, successStatus: 200, seededLessonCount: 1 },
  { operation: AUTHORING_OPERATIONS.UPDATE_QUIZ_LESSON, successStatus: 200, seededLessonCount: 0 },
  { operation: AUTHORING_OPERATIONS.REORDER_LESSON, successStatus: 200, seededLessonCount: 2 },
  { operation: AUTHORING_OPERATIONS.DELETE_LESSON, successStatus: 200, seededLessonCount: 1 },
  {
    operation: AUTHORING_OPERATIONS.CLEAR_AI_MENTOR_AVATAR,
    successStatus: 201,
    seededLessonCount: 1,
  },
];

export type AuthoringOperationCase = (typeof AUTHORING_OPERATION_CASES)[number];

export const ALLOWED_AUTHORING_ACTOR_CASES = [
  { actor: AUTHORING_ACTORS.COURSE_AUTHOR },
  { actor: AUTHORING_ACTORS.ADMIN },
];

export const DENIED_AUTHORING_ACTOR_CASES = [
  { actor: AUTHORING_ACTORS.OTHER_CONTENT_CREATOR, expectedMessage: "common.toast.noAccess" },
  { actor: AUTHORING_ACTORS.STUDENT, expectedMessage: "auth.error.missingPermission" },
];

export const LESSON_TITLE = "Access check lesson";
export const RENAMED_LESSON_TITLE = "Renamed by an editor";
export const EMBED_URL = "https://example.com/embed";

export const SINGLE_CHOICE_QUESTION = {
  type: ASSESSMENT_QUESTION_TYPES.SINGLE_CHOICE,
  title: "Ready?",
  options: [
    { optionText: "Yes", isCorrect: true, displayOrder: 1 },
    { optionText: "No", isCorrect: false, displayOrder: 2 },
  ],
};

export const QUIZ_LESSON_BODY = {
  title: LESSON_TITLE,
  type: LESSON_TYPES.QUIZ,
  thresholdScore: 50,
  attemptsLimit: null,
  quizCooldownInHours: null,
  questions: [SINGLE_CHOICE_QUESTION],
};

export const DISPLAY_ORDER_MOVES = [
  {
    move: "moves the first lesson to the end and shifts the others up",
    movedLessonIndex: 0,
    targetDisplayOrder: 3,
    expectedOrderByIndex: [1, 2, 0],
  },
  {
    move: "moves the middle lesson to the start and shifts the first one down",
    movedLessonIndex: 1,
    targetDisplayOrder: 1,
    expectedOrderByIndex: [1, 0, 2],
  },
  {
    move: "keeps the order when the lesson stays in place",
    movedLessonIndex: 1,
    targetDisplayOrder: 2,
    expectedOrderByIndex: [0, 1, 2],
  },
];

export const AI_MENTOR_AVATAR_REFERENCE = "lessons/ai-mentor-avatars/avatar.png";
