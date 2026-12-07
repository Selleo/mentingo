export const LESSON_VIEWERS = {
  ENROLLED_STUDENT: "an enrolled student",
  UNENROLLED_STUDENT: "a student who is not enrolled",
  COURSE_AUTHOR: "the course author",
  OTHER_CONTENT_CREATOR: "a content creator who does not own the course",
  ADMIN: "an admin",
  MANAGING_GROUP_MANAGER: "a manager of a group assigned to the course",
  UNRELATED_GROUP_MANAGER: "a manager of an unrelated group",
} as const;

export type LessonViewer = (typeof LESSON_VIEWERS)[keyof typeof LESSON_VIEWERS];

export const LESSON_PROGRESS_OUTCOMES = {
  STARTED: "starts the lesson progress",
  UNTOUCHED: "records no progress",
} as const;

export type LessonProgressOutcome =
  (typeof LESSON_PROGRESS_OUTCOMES)[keyof typeof LESSON_PROGRESS_OUTCOMES];

export const LESSON_VIEW_CASES = [
  { viewer: LESSON_VIEWERS.ENROLLED_STUDENT, progress: LESSON_PROGRESS_OUTCOMES.STARTED },
  { viewer: LESSON_VIEWERS.COURSE_AUTHOR, progress: LESSON_PROGRESS_OUTCOMES.UNTOUCHED },
  { viewer: LESSON_VIEWERS.OTHER_CONTENT_CREATOR, progress: LESSON_PROGRESS_OUTCOMES.UNTOUCHED },
  { viewer: LESSON_VIEWERS.ADMIN, progress: LESSON_PROGRESS_OUTCOMES.UNTOUCHED },
  { viewer: LESSON_VIEWERS.MANAGING_GROUP_MANAGER, progress: LESSON_PROGRESS_OUTCOMES.UNTOUCHED },
];

export const LESSON_VIEW_REJECTION_CASES = [
  {
    viewer: LESSON_VIEWERS.UNENROLLED_STUDENT,
    expectedStatus: 401,
    expectedMessage: "common.toast.lessonAccessDenied",
  },
  {
    viewer: LESSON_VIEWERS.UNRELATED_GROUP_MANAGER,
    expectedStatus: 404,
    expectedMessage: "common.toast.notFound",
  },
];

export const RESOURCE_ATTACHMENTS = {
  LESSON: "attached to the lesson",
  UNATTACHED: "not yet attached to any lesson",
} as const;

export type ResourceAttachment = (typeof RESOURCE_ATTACHMENTS)[keyof typeof RESOURCE_ATTACHMENTS];

export const RESOURCE_STREAM_CASES = [
  { viewer: LESSON_VIEWERS.ENROLLED_STUDENT, attachment: RESOURCE_ATTACHMENTS.LESSON },
  { viewer: LESSON_VIEWERS.COURSE_AUTHOR, attachment: RESOURCE_ATTACHMENTS.UNATTACHED },
];

export const RESOURCE_STREAM_REJECTION_CASES = [
  {
    viewer: LESSON_VIEWERS.UNENROLLED_STUDENT,
    attachment: RESOURCE_ATTACHMENTS.LESSON,
    expectedStatus: 403,
    expectedMessage: "common.toast.lessonAccessDenied",
  },
  {
    viewer: LESSON_VIEWERS.ENROLLED_STUDENT,
    attachment: RESOURCE_ATTACHMENTS.UNATTACHED,
    expectedStatus: 404,
    expectedMessage: "common.toast.notFound",
  },
];

export const VIDEO_CONTENT_TYPE = "video/mp4";

export const QUIZ_RETAKE_REJECTIONS = {
  NOT_ANSWERED_YET: "the quiz has not been answered yet",
  ATTEMPT_LIMIT_REACHED: "the attempt limit is reached and the cooldown is running",
} as const;

export type QuizRetakeRejection =
  (typeof QUIZ_RETAKE_REJECTIONS)[keyof typeof QUIZ_RETAKE_REJECTIONS];

export const QUIZ_RETAKE_REJECTION_CASES = [
  {
    rejection: QUIZ_RETAKE_REJECTIONS.NOT_ANSWERED_YET,
    expectedMessage: "studentLessonView.validation.quizNotAnsweredYet",
  },
  {
    rejection: QUIZ_RETAKE_REJECTIONS.ATTEMPT_LIMIT_REACHED,
    expectedMessage: "studentLessonView.validation.quizRetakeUnavailable",
  },
];

export const EMBED_RESOURCE = {
  fileUrl: "https://example.com/embed",
  contentType: "text/html",
  metadata: { allowFullscreen: true },
  title: "Embedded tool",
  description: "Interactive widget",
};
