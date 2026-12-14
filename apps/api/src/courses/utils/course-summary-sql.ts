import { sql } from "drizzle-orm";

import { chaptersOfCourseVersion } from "src/course-versions/course-version.sql";
import { chapters, courses, coursesSummaryStats, lessons } from "src/storage/schema";

import type { CourseVersionViewer } from "src/course-versions/course-version.types";

export const courseLessonCountSql = (viewer: CourseVersionViewer) => sql<number>`(
  SELECT COUNT(*)::int
  FROM ${lessons}
  INNER JOIN ${chapters} ON ${chapters.id} = ${lessons.chapterId}
  WHERE ${chaptersOfCourseVersion(courses.id, viewer)}
)`;

export const courseHasFreeChaptersSql = (viewer: CourseVersionViewer) => sql<boolean>`
  EXISTS (
    SELECT 1
    FROM ${chapters}
    WHERE ${chaptersOfCourseVersion(courses.id, viewer)}
      AND ${chapters.isFreemium} = TRUE
  )
`;

/** Requires `coursesSummaryStats` to be joined in the query. */
export const courseEnrolledParticipantCountSql = () =>
  sql<number>`COALESCE(${coursesSummaryStats.freePurchasedCount} + ${coursesSummaryStats.paidPurchasedCount}, 0)`;
