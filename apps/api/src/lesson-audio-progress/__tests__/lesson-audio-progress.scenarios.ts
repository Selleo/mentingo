import { LESSON_AUDIO_PROGRESS_ERROR_KEYS } from "../lesson-audio-progress.types";

export const AUDIO_PROGRESS_REJECTION_KINDS = {
  UNSUPPORTED_BUCKET_SIZE: "unsupportedBucketSize",
  UNKNOWN_RESOURCE: "unknownResource",
  NON_AUDIO_RESOURCE: "nonAudioResource",
  QUIZ_LESSON: "quizLesson",
  UNENROLLED_STUDENT: "unenrolledStudent",
} as const;

export type AudioProgressRejectionKind =
  (typeof AUDIO_PROGRESS_REJECTION_KINDS)[keyof typeof AUDIO_PROGRESS_REJECTION_KINDS];

export const AUDIO_PROGRESS_REJECTIONS = [
  {
    case: "the bucket size is not the supported one",
    kind: AUDIO_PROGRESS_REJECTION_KINDS.UNSUPPORTED_BUCKET_SIZE,
    expectedStatus: 400,
    expectedMessage: LESSON_AUDIO_PROGRESS_ERROR_KEYS.UNSUPPORTED_BUCKET_SIZE,
  },
  {
    case: "the resource is not attached to the lesson",
    kind: AUDIO_PROGRESS_REJECTION_KINDS.UNKNOWN_RESOURCE,
    expectedStatus: 404,
    expectedMessage: LESSON_AUDIO_PROGRESS_ERROR_KEYS.RESOURCE_NOT_FOUND,
  },
  {
    case: "the attached resource is not audio",
    kind: AUDIO_PROGRESS_REJECTION_KINDS.NON_AUDIO_RESOURCE,
    expectedStatus: 400,
    expectedMessage: LESSON_AUDIO_PROGRESS_ERROR_KEYS.INVALID_RESOURCE_TYPE,
  },
  {
    case: "the lesson is not a content lesson",
    kind: AUDIO_PROGRESS_REJECTION_KINDS.QUIZ_LESSON,
    expectedStatus: 400,
    expectedMessage: LESSON_AUDIO_PROGRESS_ERROR_KEYS.UNSUPPORTED_LESSON_TYPE,
  },
  {
    case: "the student is not enrolled in the course",
    kind: AUDIO_PROGRESS_REJECTION_KINDS.UNENROLLED_STUDENT,
    expectedStatus: 403,
    expectedMessage: LESSON_AUDIO_PROGRESS_ERROR_KEYS.ACCESS_DENIED,
  },
] as const;

export const AUDIO_DURATION_SECONDS = 30;
