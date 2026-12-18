import { Inject, Injectable } from "@nestjs/common";
import { COURSE_ENROLLMENT, COURSE_STATUSES } from "@repo/shared";
import { and, eq, isNull, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { activeLearningState } from "src/course-repetition/course-learning-state.sql";
import {
  learnerCourseVersionViewer,
  resolvedCourseVersionId,
} from "src/course-versions/course-version.sql";
import { DB } from "src/storage/db/db.providers";
import {
  chapters,
  courseStudentMode,
  courses,
  lessons,
  permissionRoleRuleSets,
  permissionRoles,
  permissionRuleSetPermissions,
  permissionUserRoles,
  settings,
  studentCourses,
  studentLessonProgress,
  users,
} from "src/storage/schema";

import type { UUIDType } from "src/common";
import type { LessonTypes } from "src/lesson/lesson.type";

@Injectable()
export class LessonProgressAccessRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async findLessonAccessDetails(
    lessonId: UUIDType,
    userId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [lessonAccessDetails] = await dbInstance
      .select({
        isAssigned: sql<boolean>`CASE WHEN ${studentCourses.status} = ${COURSE_ENROLLMENT.ENROLLED} THEN TRUE ELSE FALSE END`,
        isFreemium: sql<boolean>`CASE WHEN ${chapters.isFreemium} THEN TRUE ELSE FALSE END`,
        attempts: sql<number>`${studentLessonProgress.attempts}`,
        lessonIsCompleted: sql<boolean>`CASE WHEN ${studentLessonProgress.completedAt} IS NOT NULL THEN TRUE ELSE FALSE END`,
        lessonType: sql<LessonTypes>`${lessons.type}`,
        chapterId: sql<string>`${chapters.id}`,
        courseId: sql<string>`${chapters.courseId}`,
        courseStatus: courses.status,
        isPublicCoursePreview: sql<boolean>`
          ${courses.status} = ${COURSE_STATUSES.PUBLISHED}
          AND ${courses.isArchived} = FALSE
          AND ${courses.priceInCents} = 0
          AND COALESCE(${studentCourses.status} = ${COURSE_ENROLLMENT.ENROLLED}, FALSE) = FALSE
          AND EXISTS (
            SELECT 1 FROM ${settings}
            WHERE ${settings.userId} IS NULL
              AND ${settings.tenantId} = ${courses.tenantId}
              AND COALESCE((${settings.settings}->>'publicCoursePreviewEnabled')::boolean, FALSE)
          )`,
        isCourseAuthor: sql<boolean>`${courses.authorId} = ${userId}`,
        isInLearnerVersion: sql<boolean>`COALESCE(${eq(
          chapters.courseVersionId,
          resolvedCourseVersionId(chapters.courseId, learnerCourseVersionViewer(userId)),
        )}, FALSE)`,
      })
      .from(lessons)
      .leftJoin(users, eq(users.id, userId))
      .leftJoin(
        studentLessonProgress,
        and(
          eq(studentLessonProgress.lessonId, lessons.id),
          eq(studentLessonProgress.studentId, userId),
          activeLearningState(studentLessonProgress.learningStateId),
        ),
      )
      .leftJoin(chapters, eq(lessons.chapterId, chapters.id))
      .leftJoin(courses, eq(courses.id, chapters.courseId))
      .leftJoin(
        studentCourses,
        and(eq(studentCourses.courseId, chapters.courseId), eq(studentCourses.studentId, userId)),
      )
      .where(and(eq(lessons.id, lessonId), isNull(users.deletedAt)));

    return lessonAccessDetails;
  }

  async hasStudentModeForLessonCourse(
    lessonId: UUIDType,
    userId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [studentMode] = await dbInstance
      .select({ id: courseStudentMode.id })
      .from(courseStudentMode)
      .innerJoin(chapters, eq(chapters.courseId, courseStudentMode.courseId))
      .innerJoin(lessons, eq(lessons.chapterId, chapters.id))
      .where(and(eq(courseStudentMode.userId, userId), eq(lessons.id, lessonId)));

    return Boolean(studentMode);
  }

  async upsertCourseEnrollment(
    courseId: UUIDType,
    studentId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .insert(studentCourses)
      .values({
        studentId,
        courseId,
        enrolledAt: sql`NOW()`,
        status: COURSE_ENROLLMENT.ENROLLED,
      })
      .onConflictDoUpdate({
        target: [studentCourses.studentId, studentCourses.courseId],
        set: {
          enrolledAt: sql`EXCLUDED.enrolled_at`,
          status: sql`EXCLUDED.status`,
        },
      });
  }

  async findUserIdentity(userId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [userIdentity] = await dbInstance
      .select({ userId: users.id, email: users.email, tenantId: users.tenantId })
      .from(users)
      .where(eq(users.id, userId));

    return userIdentity;
  }

  async findUserRolePermissions(
    userId: UUIDType,
    tenantId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    return dbInstance
      .select({
        roleSlug: permissionRoles.slug,
        permission: permissionRuleSetPermissions.permission,
      })
      .from(permissionUserRoles)
      .innerJoin(
        permissionRoles,
        and(
          eq(permissionRoles.id, permissionUserRoles.roleId),
          eq(permissionRoles.tenantId, permissionUserRoles.tenantId),
        ),
      )
      .leftJoin(
        permissionRoleRuleSets,
        and(
          eq(permissionRoleRuleSets.roleId, permissionRoles.id),
          eq(permissionRoleRuleSets.tenantId, permissionRoles.tenantId),
        ),
      )
      .leftJoin(
        permissionRuleSetPermissions,
        and(
          eq(permissionRuleSetPermissions.ruleSetId, permissionRoleRuleSets.ruleSetId),
          eq(permissionRuleSetPermissions.tenantId, permissionRoleRuleSets.tenantId),
        ),
      )
      .where(
        and(eq(permissionUserRoles.userId, userId), eq(permissionUserRoles.tenantId, tenantId)),
      );
  }
}
