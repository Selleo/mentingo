import { COURSE_ENROLLMENT, COURSE_LEARNING_STATE_KINDS } from "@repo/shared";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { QueryBuilder } from "drizzle-orm/pg-core";

import {
  chaptersOfCourseVersion,
  learnerCourseVersionViewer,
} from "src/course-versions/course-version.sql";
import { chapters, courseLearningStates, courses, studentCourses } from "src/storage/schema";

import type { SQLWrapper } from "drizzle-orm";
import type { CourseVersionViewer } from "src/course-versions/course-version.types";

const queryBuilder = new QueryBuilder();

/** Chapters a learner can finish: an empty chapter has nothing to finish, so it does not count. */
export const countedChapterCountSql = (viewer: CourseVersionViewer) =>
  sql<number>`(${queryBuilder
    .select({ chapterCount: count() })
    .from(chapters)
    .where(
      and(chaptersOfCourseVersion(courses.id, viewer), gt(chapters.lessonCount, 0)),
    )})::INTEGER`;

/** Chapters the joined `studentCourses` learner can finish, in the version they are on. */
export const enrolledLearnerChapterCountSql = () =>
  countedChapterCountSql(learnerCourseVersionViewer(studentCourses.studentId));

export const studentCourseProgressOrderSql = () => sql<number>`CASE
  WHEN ${enrolledLearnerChapterCountSql()} > 0
    THEN COALESCE(${
      studentCourses.finishedChapterCount
    }, 0)::numeric / ${enrolledLearnerChapterCountSql()}
  ELSE 0
END`;

/** The learner has completed the course once; repeating it or new content does not undo that. */
export const studentCourseCompletedSql = () =>
  sql<boolean>`COALESCE(${studentCourses.status} = ${COURSE_ENROLLMENT.ENROLLED} AND ${studentCourses.completedAt} IS NOT NULL, FALSE)`;

/** When the learner last opened or completed the course; enrollments older than open tracking use their enrollment date. */
export const studentCourseLastActivitySql = () =>
  sql<
    string | null
  >`COALESCE(GREATEST(${studentCourses.lastOpenedAt}, ${studentCourses.completedAt}), ${studentCourses.enrolledAt})`;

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
 * course's current non-empty chapters, capped at 100% because chapters can be removed after they were finished.
 */
const courseProgressPercentageSql = ({
  finishedChapterCount,
  isCompleted,
}: {
  finishedChapterCount: SQLWrapper;
  isCompleted: SQLWrapper;
}) => sql<number>`(CASE
  WHEN ${isCompleted} THEN 100
  WHEN ${enrolledLearnerChapterCountSql()} > 0
    THEN LEAST(100, ROUND(COALESCE(${finishedChapterCount}, 0) * 100.0 / ${enrolledLearnerChapterCountSql()}))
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
