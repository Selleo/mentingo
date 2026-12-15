import { COURSE_LEARNING_STATE_KINDS } from "@repo/shared";
import {
  and,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { alias, QueryBuilder } from "drizzle-orm/pg-core";

import { chaptersOfAllCourseVersions } from "src/course-versions/course-version.sql";
import {
  aiMentorLessons,
  aiMentorThreads,
  assessmentAttempts,
  assessments,
  chapters,
  courseLearningStates,
  lessonAudioProgress,
  lessonVideoProgress,
  lessons,
  scormAttempts,
  studentChapterProgress,
  studentLessonProgress,
} from "src/storage/schema";

import { courseLearningContext } from "./course-learning-context";

import type { SQL, SQLWrapper } from "drizzle-orm";
import type { AnyPgColumn, AnyPgTable } from "drizzle-orm/pg-core";

/** The run columns these conditions read, from `course_learning_states` or an alias of it. */
type LearningStateColumns = Record<
  "id" | "courseId" | "studentId" | "kind" | "completedAt" | "createdAt",
  AnyPgColumn
>;

const queryBuilder = new QueryBuilder();

/**
 * Learner writes hold this course lock shared and a publish holds it exclusively, so a publish
 * never moves a run while its learner is recording progress.
 */
export const courseLearningWritesLock = (courseId: string) =>
  sql`hashtextextended(${`course-learning-writes:${courseId}`}, 0)`;
const learningState = alias(courseLearningStates, "learning_state");
const repetitionState = alias(courseLearningStates, "repetition_state");

// Null remains the current state for legacy fixtures and progress created before enrollment.
export const currentLearningState = (column: SQLWrapper) =>
  sql<boolean>`${or(
    isNull(column),
    exists(
      queryBuilder
        .select({ id: learningState.id })
        .from(learningState)
        .where(
          and(
            eq(learningState.id, column),
            eq(learningState.kind, COURSE_LEARNING_STATE_KINDS.CURRENT),
          ),
        ),
    ),
  )}`;

export const activeLearningState = (column: SQLWrapper) => {
  const expected = courseLearningContext.getStore();
  const matchesExpectedState = expected?.learningStateId
    ? eq(column, expected.learningStateId)
    : isNull(column);
  if (expected?.readOnly) return sql<boolean>`${matchesExpectedState}`;
  return sql<boolean>`${and(
    or(
      isNull(column),
      exists(
        queryBuilder
          .select({ id: learningState.id })
          .from(learningState)
          .where(
            and(
              eq(learningState.id, column),
              ne(learningState.kind, COURSE_LEARNING_STATE_KINDS.CLOSED),
              or(
                eq(learningState.kind, COURSE_LEARNING_STATE_KINDS.REPETITION),
                notExists(
                  queryBuilder
                    .select({ id: repetitionState.id })
                    .from(repetitionState)
                    .where(
                      and(
                        eq(repetitionState.courseId, learningState.courseId),
                        eq(repetitionState.studentId, learningState.studentId),
                        eq(repetitionState.tenantId, learningState.tenantId),
                        eq(repetitionState.kind, COURSE_LEARNING_STATE_KINDS.REPETITION),
                      ),
                    ),
                ),
              ),
            ),
          ),
      ),
    ),
    expected ? matchesExpectedState : undefined,
  )}`;
};

/**
 * Orders a learner's runs so the one they work in comes first: the open repetition, then the
 * open current run, newest first. Combine with `openLearningState` to leave closed runs out.
 */
export const activeLearningStateFirst = (learningStates: LearningStateColumns): SQL[] => [
  sql`CASE WHEN ${learningStates.kind} = ${COURSE_LEARNING_STATE_KINDS.REPETITION} THEN 0 ELSE 1 END`,
  desc(learningStates.createdAt),
];

export const openLearningState = (learningStates: LearningStateColumns) =>
  ne(learningStates.kind, COURSE_LEARNING_STATE_KINDS.CLOSED);

/**
 * Whether the learner has started the run: it is completed, or anything was recorded in it
 * (opened lessons, video or audio progress, quiz attempts, SCORM attempts, AI mentor threads).
 * The current run also owns the course's progress not yet bound to any run.
 */
export const learningStateStarted = (learningStates: LearningStateColumns) => {
  const courseChapterIds = queryBuilder
    .select({ id: chapters.id })
    .from(chapters)
    .where(chaptersOfAllCourseVersions(learningStates.courseId));
  const courseLessonIds = queryBuilder
    .select({ id: lessons.id })
    .from(lessons)
    .where(inArray(lessons.chapterId, courseChapterIds));

  const recordedInRun = (learningStateId: AnyPgColumn, unboundRecordOfCourse: SQL) =>
    or(
      eq(learningStateId, learningStates.id),
      and(
        isNull(learningStateId),
        eq(learningStates.kind, COURSE_LEARNING_STATE_KINDS.CURRENT),
        unboundRecordOfCourse,
      ),
    );

  const recordedIn = (table: AnyPgTable, learnerMatch: SQL, runMatch: SQL | undefined) =>
    exists(
      queryBuilder
        .select({ found: sql`1` })
        .from(table)
        .where(and(learnerMatch, runMatch)),
    );

  return sql<boolean>`${or(
    isNotNull(learningStates.completedAt),
    recordedIn(
      studentLessonProgress,
      eq(studentLessonProgress.studentId, learningStates.studentId),
      recordedInRun(
        studentLessonProgress.learningStateId,
        inArray(studentLessonProgress.chapterId, courseChapterIds),
      ),
    ),
    recordedIn(
      studentChapterProgress,
      eq(studentChapterProgress.studentId, learningStates.studentId),
      recordedInRun(
        studentChapterProgress.learningStateId,
        eq(studentChapterProgress.courseId, learningStates.courseId),
      ),
    ),
    recordedIn(
      lessonVideoProgress,
      eq(lessonVideoProgress.studentId, learningStates.studentId),
      recordedInRun(
        lessonVideoProgress.learningStateId,
        inArray(lessonVideoProgress.lessonId, courseLessonIds),
      ),
    ),
    recordedIn(
      lessonAudioProgress,
      eq(lessonAudioProgress.studentId, learningStates.studentId),
      recordedInRun(
        lessonAudioProgress.learningStateId,
        inArray(lessonAudioProgress.lessonId, courseLessonIds),
      ),
    ),
    recordedIn(
      scormAttempts,
      eq(scormAttempts.studentId, learningStates.studentId),
      recordedInRun(
        scormAttempts.learningStateId,
        eq(scormAttempts.courseId, learningStates.courseId),
      ),
    ),
    recordedIn(
      assessmentAttempts,
      eq(assessmentAttempts.learnerId, learningStates.studentId),
      recordedInRun(
        assessmentAttempts.learningStateId,
        inArray(
          assessmentAttempts.assessmentId,
          queryBuilder
            .select({ id: assessments.id })
            .from(assessments)
            .where(inArray(assessments.lessonId, courseLessonIds)),
        ),
      ),
    ),
    recordedIn(
      aiMentorThreads,
      eq(aiMentorThreads.userId, learningStates.studentId),
      recordedInRun(
        aiMentorThreads.learningStateId,
        inArray(
          aiMentorThreads.aiMentorLessonId,
          queryBuilder
            .select({ id: aiMentorLessons.id })
            .from(aiMentorLessons)
            .where(inArray(aiMentorLessons.lessonId, courseLessonIds)),
        ),
      ),
    ),
  )}`;
};
