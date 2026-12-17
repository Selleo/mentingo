import { COURSE_ENROLLMENT } from "@repo/shared";
import { sql } from "drizzle-orm";

import { chapters, courses, lessons, studentCourses, users } from "src/storage/schema";

export const courseLessonCountSql = () => sql<number>`(
  SELECT COUNT(*)::int
  FROM ${lessons}
  INNER JOIN ${chapters} ON ${chapters.id} = ${lessons.chapterId}
  WHERE ${chapters.courseId} = ${courses.id}
)`;

export const courseHasFreeChaptersSql = () => sql<boolean>`
  EXISTS (
    SELECT 1
    FROM ${chapters}
    WHERE ${chapters.courseId} = ${courses.id}
      AND ${chapters.isFreemium} = TRUE
  )
`;

export const courseEnrolledParticipantCountSql = () => sql<number>`(
  SELECT COUNT(DISTINCT ${studentCourses.studentId})::int
  FROM ${studentCourses}
  INNER JOIN ${users} ON ${users.id} = ${studentCourses.studentId}
  WHERE ${studentCourses.courseId} = ${courses.id}
    AND ${studentCourses.status} = ${COURSE_ENROLLMENT.ENROLLED}
    AND ${users.deletedAt} IS NULL
)`;
