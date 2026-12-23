export type QuizForm = {
  briefResponses: Record<string, string>;
  detailedResponses: Record<string, string>;
  singleAnswerQuestions: {
    [key: string]: Record<string, string | null>;
  };
  multiAnswerQuestions: {
    [key: string]: {
      [key: string]: string | null;
    };
  };
  photoQuestionSingleChoice: {
    [key: string]: Record<string, string | null>;
  };
  photoQuestionMultipleChoice: {
    [key: string]: {
      [key: string]: string | null;
    };
  };
  trueOrFalseQuestions: {
    [key: string]: {
      [key: string]: string | null;
    };
  };
  fillInTheBlanksText: {
    [key: string]: {
      [key: string]: string | null;
    };
  };
  fillInTheBlanksDnd: {
    [key: string]: {
      [key: string]: string | null;
    };
  };
  scaleQuestions: {
    [key: string]: {
      [key: string]: string | null;
    };
  };
  matchingQuestions: {
    [key: string]: {
      [key: string]: string | null;
    };
  };
};

export type LessonPreviewUser = {
  displayName: string;
  profilePictureUrl?: string | null;
};

export const LESSON_PROGRESS_STATUSES = {
  NOT_STARTED: "not_started",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  BLOCKED: "blocked",
  AWAITING_REVIEW: "awaiting_review",
  FAILED: "failed",
} as const;

export type ProgressStatus =
  (typeof LESSON_PROGRESS_STATUSES)[keyof typeof LESSON_PROGRESS_STATUSES];

/** Visual state of a lesson or chapter in the lesson sidebar outline. */
export const LESSON_OUTLINE_STATES = {
  DONE: "done",
  CURRENT: "current",
  TODO: "todo",
  LOCKED: "locked",
} as const;

export type LessonOutlineState = (typeof LESSON_OUTLINE_STATES)[keyof typeof LESSON_OUTLINE_STATES];
