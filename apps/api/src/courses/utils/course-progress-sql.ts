import { COURSE_ENROLLMENT, COURSE_LEARNING_STATE_KINDS } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { QueryBuilder } from "drizzle-orm/pg-core";

import { courseLearningStates, courses, studentCourses } from "src/storage/schema";

import type { SQLWrapper } from "drizzle-orm";

const queryBuilder = new QueryBuilder();

export const studentCourseProgressOrderSql = () => sql<number>`CASE
  WHEN ${courses.chapterCount} > 0
    THEN COALESCE(${studentCourses.finishedChapterCount}, 0)::numeric / ${courses.chapterCount}
  ELSE 0
END`;

/** The learner has completed the course once; repeating it or new content does not undo that. */
export const studentCourseCompletedSql = () =>
  sql<boolean>`COALESCE(${studentCourses.status} = ${COURSE_ENROLLMENT.ENROLLED} AND ${studentCourses.completedAt} IS NOT NULL, FALSE)`;

/** Finished chapters of the learner's repetition in progress, or null when not repeating. */
export const repetitionFinishedChapterCountSql = () =>
  sql<number | null>`${queryBuilder
    .select({ finishedChapterCount: courseLearningStates.finishedChapterCount })
    .from(courseLearningStates)
    .where(
      and(
        eq(courseLearningStates.courseId, courses.id),
        eq(courseLearningStates.studentId, studentCourses.studentId),
        eq(courseLearningStates.kind, COURSE_LEARNING_STATE_KINDS.REPETITION),
      ),
    )}`;

/**
 * The single progress rule: a completed attempt is 100%, otherwise finished chapters over the
 * course's current chapters, capped at 100% because chapters can be removed after they were finished.
 */
const courseProgressPercentageSql = ({
  finishedChapterCount,
  isCompleted,
}: {
  finishedChapterCount: SQLWrapper;
  isCompleted: SQLWrapper;
}) => sql<number>`(CASE
  WHEN ${isCompleted} THEN 100
  WHEN ${courses.chapterCount} > 0
    THEN LEAST(100, ROUND(COALESCE(${finishedChapterCount}, 0) * 100.0 / ${courses.chapterCount}))
  ELSE 0
END)::INTEGER`;

/** Progress of the learner's enrollment, as shown on course cards. */
export const studentCourseProgressPercentageSql = () =>
  courseProgressPercentageSql({
    finishedChapterCount: studentCourses.finishedChapterCount,
    isCompleted: studentCourseCompletedSql(),
  });

/** Progress of the attempt the learner is working on: a repetition in progress counts on its own. */
export const activeAttemptProgressPercentageSql = () =>
  courseProgressPercentageSql({
    finishedChapterCount: sql`COALESCE(${repetitionFinishedChapterCountSql()}, ${
      studentCourses.finishedChapterCount
    })`,
    isCompleted: sql`${studentCourseCompletedSql()} AND ${repetitionFinishedChapterCountSql()} IS NULL`,
  });
