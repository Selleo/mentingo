import { LESSON_TYPES } from "src/lesson/lesson.type";

import type { CourseStatus, PermissionKey, SupportedLanguages } from "@repo/shared";
import type { ResponseAiJudgeJudgementBody } from "src/ai/utils/ai.schema";
import type { DatabasePg, UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { CourseRepetitionResponse } from "src/course-repetition/course-repetition.schema";
import type { LessonTypes } from "src/lesson/lesson.type";
import type { LessonProgressAccessRepository } from "src/studentLessonProgress/repositories/lesson-progress-access.repository";

export const STUDENT_LESSON_PROGRESS_MESSAGE_KEYS = {
  LESSON_COMPLETED: "studentLessonView.scorm.lessonFinished",
  LESSON_PROGRESS_RESET: "studentLessonView.scorm.progressReset",
  LESSON_PROGRESS_UPDATED: "studentLessonView.scorm.progressUpdated",
} as const;

/** Why a learner's course progress is recounted; only a reopened lesson may withdraw completion. */
export const COURSE_PROGRESS_RECOUNT_REASONS = {
  LESSON_PROGRESSED: "lesson_progressed",
  LESSON_REOPENED: "lesson_reopened",
  COURSE_CONTENT_CHANGED: "course_content_changed",
} as const;

export type CourseProgressRecountReason =
  (typeof COURSE_PROGRESS_RECOUNT_REASONS)[keyof typeof COURSE_PROGRESS_RECOUNT_REASONS];

export const COURSE_COMPLETION_STEPS = {
  COMPLETE_COURSE: "complete_course",
  KEEP_COURSE_COMPLETED: "keep_course_completed",
  MARK_COURSE_IN_PROGRESS: "mark_course_in_progress",
  UPDATE_REPETITION_PROGRESS: "update_repetition_progress",
} as const;

export type CourseCompletionStep =
  (typeof COURSE_COMPLETION_STEPS)[keyof typeof COURSE_COMPLETION_STEPS];

export type CourseCompletionFacts = {
  isRepeating: boolean;
  isCompleted: boolean;
  hasFinishedEveryChapter: boolean;
  recountReason: CourseProgressRecountReason;
};

export const COURSE_PROGRESS_RECOUNT_JOB_NAME = "recount-course-progress";

/** Learners recounted per page, each in a short transaction of their own. */
export const COURSE_PROGRESS_RECOUNT_PAGE_SIZE = 200;

export type CourseProgressRecountScope = {
  courseId: UUIDType;
  chapterId: UUIDType | null;
  actorId: UUIDType;
  studentIds?: UUIDType[];
};

export type LearnerPageRequest = {
  afterStudentId: UUIDType | null;
  limit: number;
};

/** Lessons whose progress counts as started as soon as the learner opens them. */
export const LESSON_TYPES_STARTED_ON_OPEN: readonly LessonTypes[] = [
  LESSON_TYPES.QUIZ,
  LESSON_TYPES.CONTENT,
  LESSON_TYPES.AI_MENTOR,
];

export type StudentLessonProgressMessageKey =
  (typeof STUDENT_LESSON_PROGRESS_MESSAGE_KEYS)[keyof typeof STUDENT_LESSON_PROGRESS_MESSAGE_KEYS];

export type MarkLessonAsIncompleteParams = {
  id: UUIDType;
  studentId: UUIDType;
  userPermissions?: PermissionKey[];
  actor?: CurrentUserType;
  dbInstance?: DatabasePg;
  resetStarted?: boolean;
};

export type MarkLessonProgressResult = {
  messageKey: StudentLessonProgressMessageKey | null;
};

export type EnsureDraftCourseProgressAllowedParams = {
  courseStatus: CourseStatus | null;
  isCourseAuthor: boolean;
  isLearningModeActive: boolean;
  userPermissions: PermissionKey[];
};

export type LessonProgressAccessResult = {
  isAssigned: boolean;
  isFreemium: boolean;
  attempts: number | null;
  lessonIsCompleted: boolean;
  lessonType: LessonTypes;
  chapterId: string;
  courseId: string;
  isCourseAuthor: boolean;
  isLearningModeActive: boolean;
  canTrackProgress: boolean;
  isPublicCoursePreview: boolean;
  isInLearnerVersion: boolean;
};

export type FinishQuizProgressParams = {
  chapterId: UUIDType;
  courseId: UUIDType;
  lessonId: UUIDType;
  studentId: UUIDType;
  questionCount: number;
  correctAnswerCount: number;
  score: number;
  attemptNumber: number;
  isQuizPassed: boolean;
  language: SupportedLanguages;
  userPermissions: PermissionKey[];
  // Omitted when acting for the learner (e.g. reviewer grading); the learner is then resolved.
  actor?: CurrentUserType;
  isSupportMode: boolean;
  dbInstance: DatabasePg;
};

export type AiMentorProgressData = Omit<
  ResponseAiJudgeJudgementBody,
  "criteria" | "blockingErrors"
>;

export type MarkLessonAsCompletedParams = {
  id: UUIDType;
  studentId: UUIDType;
  userPermissions?: PermissionKey[];
  actor?: CurrentUserType;
  quizCompleted?: boolean;
  completedQuestionCount?: number;
  dbInstance?: DatabasePg;
  aiMentorLessonData?: ResponseAiJudgeJudgementBody;
  language: SupportedLanguages;
  isQuizPassed?: boolean;
};

export type LessonAccessDetails = NonNullable<
  Awaited<ReturnType<LessonProgressAccessRepository["findLessonAccessDetails"]>>
>;

export type ResolveTrackableLessonAccessParams = {
  lessonId: UUIDType;
  studentId: UUIDType;
  userPermissions: PermissionKey[];
  dbInstance?: DatabasePg;
};

export type RefreshChapterProgressParams = {
  courseId: UUIDType;
  chapterId: UUIDType;
  studentId: UUIDType;
  lessonCount: number;
  actor: ActorUserType;
  dbInstance?: DatabasePg;
};

export type RefreshCourseCompletionParams = {
  courseId: UUIDType;
  studentId: UUIDType;
  actor: ActorUserType;
  recountReason: CourseProgressRecountReason;
  dbInstance?: DatabasePg;
  language?: SupportedLanguages;
};

export type CourseCompletionChange = RefreshCourseCompletionParams & {
  dbInstance: DatabasePg;
  finishedChapterCount: number;
  repetitionInfo: CourseRepetitionResponse;
};

export type RefreshChapterAndCourseProgressParams = {
  lesson: { courseId: UUIDType; chapterId: UUIDType; chapterLessonCount: number };
  studentId: UUIDType;
  actor: ActorUserType;
  recountReason: CourseProgressRecountReason;
  dbInstance?: DatabasePg;
  language?: SupportedLanguages;
};

export type LessonCompletionEvidence = {
  lessonType: string;
  quizCompleted: boolean;
  isQuizPassed: boolean;
  aiMentorLessonData?: ResponseAiJudgeJudgementBody;
};

export type LessonProgressCompletion = {
  lessonId: UUIDType;
  studentId: UUIDType;
  completedQuestionCount: number;
  languageAnswered: SupportedLanguages | null;
};
