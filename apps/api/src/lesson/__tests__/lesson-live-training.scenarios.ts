import { LIVE_TRAINING_DELIVERY_TYPES } from "@repo/shared";

export const LIVE_LESSON_TITLE = "Live kickoff";
export const TRANSLATED_LIVE_LESSON_TITLE = "Spotkanie na żywo";
export const LIVE_TRAINING_TIMEZONE = "Europe/Warsaw";

export const OFFLINE_LIVE_TRAINING = {
  title: "Kickoff session",
  description: "Meet the cohort",
  timezone: LIVE_TRAINING_TIMEZONE,
  deliveryType: LIVE_TRAINING_DELIVERY_TYPES.OFFLINE,
  location: "Room 12",
};

export const LIVE_LESSON_CREATION_REJECTIONS = {
  BOTH_LINK_MODES: "it both creates and links a live training",
  NO_LINK_MODE: "it neither creates nor links a live training",
  UNSUPPORTED_LANGUAGE: "the course does not offer the language",
  TRANSLATION_LANGUAGE: "the language is a translation of the course",
  MISSING_CREATE_PERMISSION: "the author may not create live trainings",
  OTHER_AUTHOR: "a content creator does not own the course",
} as const;

export type LiveLessonCreationRejection =
  (typeof LIVE_LESSON_CREATION_REJECTIONS)[keyof typeof LIVE_LESSON_CREATION_REJECTIONS];

export const LIVE_LESSON_CREATION_REJECTION_CASES = [
  {
    rejection: LIVE_LESSON_CREATION_REJECTIONS.BOTH_LINK_MODES,
    expectedStatus: 400,
    expectedMessage: "liveTraining.errors.invalidLessonLinkMode",
  },
  {
    rejection: LIVE_LESSON_CREATION_REJECTIONS.NO_LINK_MODE,
    expectedStatus: 400,
    expectedMessage: "liveTraining.errors.invalidLessonLinkMode",
  },
  {
    rejection: LIVE_LESSON_CREATION_REJECTIONS.UNSUPPORTED_LANGUAGE,
    expectedStatus: 400,
    expectedMessage: "liveTraining.errors.unsupportedLessonLanguage",
  },
  {
    rejection: LIVE_LESSON_CREATION_REJECTIONS.TRANSLATION_LANGUAGE,
    expectedStatus: 400,
    expectedMessage: "liveTraining.errors.baseLanguageAssignmentRequired",
  },
  {
    rejection: LIVE_LESSON_CREATION_REJECTIONS.MISSING_CREATE_PERMISSION,
    expectedStatus: 403,
    expectedMessage: "auth.error.missingPermission",
  },
  {
    rejection: LIVE_LESSON_CREATION_REJECTIONS.OTHER_AUTHOR,
    expectedStatus: 403,
    expectedMessage: "common.toast.noAccess",
  },
];

export const LIVE_LESSON_ATTACHMENT_REJECTIONS = {
  NOT_A_LIVE_LESSON: "the lesson is not a live training lesson",
  LANGUAGE_ALREADY_LINKED: "the language already has a live training",
  MISSING_BASE_ASSIGNMENT: "the base language has no live training yet",
  UNSUPPORTED_LANGUAGE: "the course does not offer the language",
} as const;

export type LiveLessonAttachmentRejection =
  (typeof LIVE_LESSON_ATTACHMENT_REJECTIONS)[keyof typeof LIVE_LESSON_ATTACHMENT_REJECTIONS];

export const LIVE_LESSON_ATTACHMENT_REJECTION_CASES = [
  {
    rejection: LIVE_LESSON_ATTACHMENT_REJECTIONS.NOT_A_LIVE_LESSON,
    expectedMessage: "liveTraining.errors.invalidLessonType",
  },
  {
    rejection: LIVE_LESSON_ATTACHMENT_REJECTIONS.LANGUAGE_ALREADY_LINKED,
    expectedMessage: "liveTraining.errors.lessonAlreadyLinked",
  },
  {
    rejection: LIVE_LESSON_ATTACHMENT_REJECTIONS.MISSING_BASE_ASSIGNMENT,
    expectedMessage: "liveTraining.errors.baseLanguageAssignmentRequired",
  },
  {
    rejection: LIVE_LESSON_ATTACHMENT_REJECTIONS.UNSUPPORTED_LANGUAGE,
    expectedMessage: "liveTraining.errors.unsupportedLessonLanguage",
  },
];
