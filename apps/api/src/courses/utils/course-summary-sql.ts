import { COURSE_ENROLLMENT } from "@repo/shared";
import { sql } from "drizzle-orm";

import { chaptersOfCourseVersion } from "src/course-versions/course-version.sql";
import { chapters, courses, lessons, studentCourses, users } from "src/storage/schema";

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

export const courseEnrolledParticipantCountSql = () => sql<number>`(
  SELECT COUNT(DISTINCT ${studentCourses.studentId})::int
  FROM ${studentCourses}
  INNER JOIN ${users} ON ${users.id} = ${studentCourses.studentId}
  WHERE ${studentCourses.courseId} = ${courses.id}
    AND ${studentCourses.status} = ${COURSE_ENROLLMENT.ENROLLED}
    AND ${users.deletedAt} IS NULL
)`;
