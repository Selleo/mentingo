import { LESSON_VIDEO_PROGRESS_ERROR_KEYS } from "../lesson-video-progress.types";

export const VIDEO_PROGRESS_REJECTION_KINDS = {
  UNSUPPORTED_BUCKET_SIZE: "unsupportedBucketSize",
  UNKNOWN_RESOURCE: "unknownResource",
  NON_VIDEO_RESOURCE: "nonVideoResource",
  QUIZ_LESSON: "quizLesson",
  UNENROLLED_STUDENT: "unenrolledStudent",
} as const;

export type VideoProgressRejectionKind =
  (typeof VIDEO_PROGRESS_REJECTION_KINDS)[keyof typeof VIDEO_PROGRESS_REJECTION_KINDS];

export const VIDEO_PROGRESS_REJECTIONS = [
  {
    case: "the bucket size is not the supported one",
    kind: VIDEO_PROGRESS_REJECTION_KINDS.UNSUPPORTED_BUCKET_SIZE,
    expectedStatus: 400,
    expectedMessage: LESSON_VIDEO_PROGRESS_ERROR_KEYS.UNSUPPORTED_BUCKET_SIZE,
  },
  {
    case: "the resource is not attached to the lesson",
    kind: VIDEO_PROGRESS_REJECTION_KINDS.UNKNOWN_RESOURCE,
    expectedStatus: 404,
    expectedMessage: LESSON_VIDEO_PROGRESS_ERROR_KEYS.RESOURCE_NOT_FOUND,
  },
  {
    case: "the attached resource is not a video",
    kind: VIDEO_PROGRESS_REJECTION_KINDS.NON_VIDEO_RESOURCE,
    expectedStatus: 400,
    expectedMessage: LESSON_VIDEO_PROGRESS_ERROR_KEYS.INVALID_RESOURCE_TYPE,
  },
  {
    case: "the lesson is not a content lesson",
    kind: VIDEO_PROGRESS_REJECTION_KINDS.QUIZ_LESSON,
    expectedStatus: 400,
    expectedMessage: LESSON_VIDEO_PROGRESS_ERROR_KEYS.UNSUPPORTED_LESSON_TYPE,
  },
  {
    case: "the student is not enrolled in the course",
    kind: VIDEO_PROGRESS_REJECTION_KINDS.UNENROLLED_STUDENT,
    expectedStatus: 403,
    expectedMessage: LESSON_VIDEO_PROGRESS_ERROR_KEYS.ACCESS_DENIED,
  },
] as const;

export const VIDEO_DURATION_SECONDS = 30;

export const VIDEO_PROGRESS_COURSE_AUTHOR_MODES = {
  IN_LEARNING_MODE: "the course author in learning mode",
  OUTSIDE_LEARNING_MODE: "the course author outside learning mode",
} as const;

export type VideoProgressCourseAuthorMode =
  (typeof VIDEO_PROGRESS_COURSE_AUTHOR_MODES)[keyof typeof VIDEO_PROGRESS_COURSE_AUTHOR_MODES];

export const VIDEO_PROGRESS_COURSE_AUTHOR_CASES = [
  { authorMode: VIDEO_PROGRESS_COURSE_AUTHOR_MODES.IN_LEARNING_MODE, expectedStatus: 201 },
  { authorMode: VIDEO_PROGRESS_COURSE_AUTHOR_MODES.OUTSIDE_LEARNING_MODE, expectedStatus: 403 },
] as const;
