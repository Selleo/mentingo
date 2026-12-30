import { COURSE_STATUSES, LESSON_TYPES, PERMISSIONS, SUPPORTED_LANGUAGES } from "@repo/shared";

import type { CurrentUserType } from "src/common/types/current-user.type";
import type { studentLessonProgress } from "src/storage/schema";
import type { LessonAccessDetails } from "src/studentLessonProgress/studentLessonProgress.type";

export const PROGRESS_OPERATIONS = {
  START: "start",
  COMPLETE: "complete",
  REOPEN: "reopen",
} as const;

export const LEARNER: CurrentUserType = {
  userId: "student",
  email: "student@example.com",
  roleSlugs: [],
  permissions: [PERMISSIONS.LEARNING_PROGRESS_UPDATE],
  tenantId: "tenant",
};

export const REOPEN_REQUEST = {
  id: "lesson",
  studentId: LEARNER.userId,
  actor: LEARNER,
  userPermissions: LEARNER.permissions,
};

export const ENROLLED_LESSON_ACCESS: LessonAccessDetails = {
  isAssigned: true,
  isFreemium: false,
  attempts: 0,
  lessonIsCompleted: true,
  lessonType: LESSON_TYPES.CONTENT,
  chapterId: "chapter",
  courseId: "course",
  courseStatus: COURSE_STATUSES.PUBLISHED,
  isPublicCoursePreview: false,
  isCourseAuthor: false,
  isInLearnerVersion: true,
};

export const PUBLIC_PREVIEW_LESSON_ACCESS: LessonAccessDetails = {
  ...ENROLLED_LESSON_ACCESS,
  isAssigned: false,
  isFreemium: true,
  lessonIsCompleted: false,
  isPublicCoursePreview: true,
};

export const LESSON_PLACEMENT = {
  id: "lesson",
  type: LESSON_TYPES.CONTENT,
  chapterId: "chapter",
  chapterLessonCount: 1,
  courseId: "course",
};

export const REOPENED_LESSON_PROGRESS: typeof studentLessonProgress.$inferSelect = {
  id: "progress",
  learningStateId: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  studentId: LEARNER.userId,
  chapterId: "chapter",
  lessonId: "lesson",
  completedQuestionCount: 0,
  quizScore: null,
  attempts: null,
  isQuizPassed: null,
  isStarted: true,
  completedAt: null,
  languageAnswered: SUPPORTED_LANGUAGES.EN,
  tenantId: "tenant",
};
