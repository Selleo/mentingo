import { Inject, Injectable } from "@nestjs/common";
import { SUPPORTED_LANGUAGES, type LearningPathProgressStatus } from "@repo/shared";
import { and, eq, inArray, isNull, isNotNull, not, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { DatabasePg } from "src/common";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import {
  courses,
  learningPathCourses,
  learningPaths,
  permissionRoles,
  permissionUserRoles,
  studentCourses,
  studentLearningPathCourses,
  studentLearningPaths,
  users,
} from "src/storage/schema";

import type { LearningPathCourseProgressRow } from "../learning-path.types";
import type { UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";
import type { ProgressStatus } from "src/utils/types/progress.type";

@Injectable()
export class LearningPathProgressRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async getLearningPathCoursesWithDetails(pathId: UUIDType, dbInstance: DatabasePg = this.db) {
    const title = this.localizationService.getLocalizedSqlField(
      courses.title,
      SUPPORTED_LANGUAGES.EN,
    );
    const description = this.localizationService.getLocalizedSqlField(
      courses.description,
      SUPPORTED_LANGUAGES.EN,
    );

    return dbInstance
      .select({
        id: learningPathCourses.id,
        learningPathId: learningPathCourses.learningPathId,
        courseId: learningPathCourses.courseId,
        displayOrder: learningPathCourses.displayOrder,
        createdAt: learningPathCourses.createdAt,
        updatedAt: learningPathCourses.updatedAt,
        title,
        description,
        thumbnailUrl: courses.thumbnailS3Key,
        courseChapterCount: courses.chapterCount,
      })
      .from(learningPathCourses)
      .innerJoin(courses, eq(courses.id, learningPathCourses.courseId))
      .where(eq(learningPathCourses.learningPathId, pathId))
      .orderBy(learningPathCourses.displayOrder);
  }

  async getStudentLearningPathEnrollment(
    pathId: UUIDType,
    studentId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    return dbInstance.query.studentLearningPaths.findFirst({
      where: and(
        eq(studentLearningPaths.learningPathId, pathId),
        eq(studentLearningPaths.studentId, studentId),
      ),
    });
  }

  async getStudentCourseProgressByCourseIds(
    studentId: UUIDType,
    courseIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ): Promise<LearningPathCourseProgressRow[]> {
    if (courseIds.length === 0) return [];

    return dbInstance
      .select({
        courseId: studentCourses.courseId,
        progress: sql<ProgressStatus>`${studentCourses.progress}`,
        completedAt: studentCourses.completedAt,
      })
      .from(studentCourses)
      .where(
        and(eq(studentCourses.studentId, studentId), inArray(studentCourses.courseId, courseIds)),
      );
  }

  async updateStudentLearningPathProgress(
    pathId: UUIDType,
    studentId: UUIDType,
    progress: LearningPathProgressStatus,
    completedAt: string | null,
    dbInstance: DatabasePg = this.db,
  ) {
    return dbInstance
      .update(studentLearningPaths)
      .set({ progress, completedAt })
      .where(
        and(
          eq(studentLearningPaths.learningPathId, pathId),
          eq(studentLearningPaths.studentId, studentId),
        ),
      )
      .returning({ studentId: studentLearningPaths.studentId });
  }

  async getLearningPathIdsForStudentCourse(
    studentId: UUIDType,
    courseId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    return dbInstance
      .selectDistinct({ learningPathId: studentLearningPathCourses.learningPathId })
      .from(studentLearningPathCourses)
      .innerJoin(
        studentLearningPaths,
        and(
          eq(studentLearningPaths.learningPathId, studentLearningPathCourses.learningPathId),
          eq(studentLearningPaths.studentId, studentLearningPathCourses.studentId),
        ),
      )
      .where(
        and(
          eq(studentLearningPathCourses.studentId, studentId),
          eq(studentLearningPathCourses.courseId, courseId),
        ),
      );
  }

  async getStudentLearningPathCourseLinks(
    pathId: UUIDType,
    studentId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    return dbInstance
      .select({
        courseId: studentLearningPathCourses.courseId,
        createdAt: studentLearningPathCourses.createdAt,
      })
      .from(studentLearningPathCourses)
      .where(
        and(
          eq(studentLearningPathCourses.learningPathId, pathId),
          eq(studentLearningPathCourses.studentId, studentId),
        ),
      );
  }

  async insertStudentLearningPathCourseLinks(
    pathId: UUIDType,
    studentId: UUIDType,
    courseIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (courseIds.length === 0) return [];

    return dbInstance
      .insert(studentLearningPathCourses)
      .values(
        courseIds.map((courseId) => ({
          studentId,
          learningPathId: pathId,
          courseId,
        })),
      )
      .onConflictDoNothing({
        target: [
          studentLearningPathCourses.studentId,
          studentLearningPathCourses.learningPathId,
          studentLearningPathCourses.courseId,
        ],
      })
      .returning({
        courseId: studentLearningPathCourses.courseId,
        createdAt: studentLearningPathCourses.createdAt,
      });
  }

  async deleteStudentLearningPathCourseLinks(
    pathId: UUIDType,
    studentId: UUIDType,
    courseIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (courseIds.length === 0) return [];

    return dbInstance
      .delete(studentLearningPathCourses)
      .where(
        and(
          eq(studentLearningPathCourses.learningPathId, pathId),
          eq(studentLearningPathCourses.studentId, studentId),
          inArray(studentLearningPathCourses.courseId, courseIds),
        ),
      )
      .returning({
        courseId: studentLearningPathCourses.courseId,
        createdAt: studentLearningPathCourses.createdAt,
      });
  }

  async getCourseIdsWithOtherLearningPathAccess(
    learningPathId: UUIDType,
    studentId: UUIDType,
    courseIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (courseIds.length === 0) return [];

    const otherPathCourse = alias(learningPathCourses, "other_path_course");
    const priorPathCourse = alias(learningPathCourses, "prior_path_course");
    const priorStudentCourse = alias(studentCourses, "prior_student_course");
    const targetStudentCourse = alias(studentCourses, "target_student_course");

    const priorIncompleteCourseExists = dbInstance
      .select({ id: priorPathCourse.id })
      .from(priorPathCourse)
      .leftJoin(
        priorStudentCourse,
        and(
          eq(priorStudentCourse.courseId, priorPathCourse.courseId),
          eq(priorStudentCourse.studentId, studentId),
        ),
      )
      .where(
        and(
          eq(priorPathCourse.learningPathId, otherPathCourse.learningPathId),
          sql`${priorPathCourse.displayOrder} < ${otherPathCourse.displayOrder}`,
          isNull(priorStudentCourse.completedAt),
        ),
      );

    const rows = await dbInstance
      .selectDistinct({ courseId: studentLearningPathCourses.courseId })
      .from(studentLearningPathCourses)
      .innerJoin(
        otherPathCourse,
        and(
          eq(otherPathCourse.learningPathId, studentLearningPathCourses.learningPathId),
          eq(otherPathCourse.courseId, studentLearningPathCourses.courseId),
        ),
      )
      .innerJoin(learningPaths, eq(learningPaths.id, otherPathCourse.learningPathId))
      .leftJoin(
        targetStudentCourse,
        and(
          eq(targetStudentCourse.courseId, otherPathCourse.courseId),
          eq(targetStudentCourse.studentId, studentId),
        ),
      )
      .where(
        and(
          eq(studentLearningPathCourses.studentId, studentId),
          inArray(studentLearningPathCourses.courseId, courseIds),
          sql`${studentLearningPathCourses.learningPathId} <> ${learningPathId}`,
          or(
            eq(learningPaths.sequenceEnabled, false),
            isNotNull(targetStudentCourse.completedAt),
            not(sql`EXISTS (${priorIncompleteCourseExists})`),
          ),
        ),
      );

    return rows.map(({ courseId }) => courseId);
  }

  async getStudentActorInfo(
    studentId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ): Promise<ActorUserType | null> {
    const [actor] = await dbInstance
      .select({
        userId: users.id,
        email: users.email,
        tenantId: users.tenantId,
        roleSlugs: sql<
          string[]
        >`coalesce(array_agg(${permissionRoles.slug}) filter (where ${permissionRoles.slug} is not null), '{}')`,
      })
      .from(users)
      .leftJoin(permissionUserRoles, eq(permissionUserRoles.userId, users.id))
      .leftJoin(permissionRoles, eq(permissionRoles.id, permissionUserRoles.roleId))
      .where(and(eq(users.id, studentId), isNull(users.deletedAt)))
      .groupBy(users.id);

    if (!actor) return null;

    return { ...actor, permissions: [] };
  }
}
