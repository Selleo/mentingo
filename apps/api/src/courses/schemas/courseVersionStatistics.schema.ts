import { COURSE_LEARNING_STATE_CLOSE_REASONS, COURSE_LEARNING_STATE_KINDS } from "@repo/shared";
import { Type, type Static } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

export const courseStatisticsVersionSchema = Type.Object({
  id: UUIDSchema,
  major: Type.Integer(),
  minor: Type.Integer(),
  publishedAt: Type.String(),
});

export const courseStatisticsVersionsSchema = Type.Array(courseStatisticsVersionSchema);

export const learnerRunLessonResultSchema = Type.Object({
  lessonId: UUIDSchema,
  title: Type.Union([Type.String(), Type.Null()]),
  type: Type.String(),
  completedAt: Type.Union([Type.String(), Type.Null()]),
  quizScore: Type.Union([Type.Number(), Type.Null()]),
  isQuizPassed: Type.Union([Type.Boolean(), Type.Null()]),
});

export const learnerCourseRunSchema = Type.Object({
  runId: UUIDSchema,
  kind: Type.Union([
    Type.Literal(COURSE_LEARNING_STATE_KINDS.CURRENT),
    Type.Literal(COURSE_LEARNING_STATE_KINDS.REPETITION),
    Type.Literal(COURSE_LEARNING_STATE_KINDS.CLOSED),
  ]),
  closeReason: Type.Union([
    Type.Literal(COURSE_LEARNING_STATE_CLOSE_REASONS.SWITCHED_VERSION),
    Type.Literal(COURSE_LEARNING_STATE_CLOSE_REASONS.REPLACED_BY_REPETITION),
    Type.Null(),
  ]),
  courseVersionId: UUIDSchema,
  versionNumber: Type.String(),
  startedAt: Type.String(),
  completedAt: Type.Union([Type.String(), Type.Null()]),
  completedBeforeVersioning: Type.Boolean(),
  closedAt: Type.Union([Type.String(), Type.Null()]),
  lessons: Type.Array(learnerRunLessonResultSchema),
});

export const learnerCourseVersionHistorySchema = Type.Object({
  courseId: UUIDSchema,
  studentId: UUIDSchema,
  runs: Type.Array(learnerCourseRunSchema),
});

export type CourseStatisticsVersion = Static<typeof courseStatisticsVersionSchema>;
export type LearnerCourseVersionHistory = Static<typeof learnerCourseVersionHistorySchema>;
