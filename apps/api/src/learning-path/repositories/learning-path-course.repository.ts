import { Inject, Injectable } from "@nestjs/common";
import { SUPPORTED_LANGUAGES, type SupportedLanguages } from "@repo/shared";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { DatabasePg } from "src/common";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import {
  courses,
  learningPathCourses,
  learningPaths,
  studentCourses,
  studentLearningPaths,
} from "src/storage/schema";

import type {
  LearningPathCourseLink,
  LearningPathCoursePreviewGroup,
} from "../learning-path.types";
import type { UUIDType } from "src/common";
import type { ProgressStatus } from "src/utils/types/progress.type";

@Injectable()
export class LearningPathCourseRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async getLearningPathCourses(
    pathId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ): Promise<LearningPathCourseLink[]> {
    return dbInstance
      .select({
        id: learningPathCourses.id,
        learningPathId: learningPathCourses.learningPathId,
        courseId: learningPathCourses.courseId,
        displayOrder: learningPathCourses.displayOrder,
        createdAt: learningPathCourses.createdAt,
        updatedAt: learningPathCourses.updatedAt,
      })
      .from(learningPathCourses)
      .where(eq(learningPathCourses.learningPathId, pathId))
      .orderBy(learningPathCourses.displayOrder);
  }

  async getLearningPathCourseIds(pathId: UUIDType, dbInstance: DatabasePg = this.db) {
    const learningPathCourseIds = await dbInstance
      .select({
        courseId: learningPathCourses.courseId,
      })
      .from(learningPathCourses)
      .where(eq(learningPathCourses.learningPathId, pathId));

    return learningPathCourseIds.map(({ courseId }) => courseId);
  }

  async getLearningPathCourseIdsForPaths(pathIds: UUIDType[], dbInstance: DatabasePg = this.db) {
    if (pathIds.length === 0) return [];

    return dbInstance
      .select({
        learningPathId: learningPathCourses.learningPathId,
        courseId: learningPathCourses.courseId,
      })
      .from(learningPathCourses)
      .where(inArray(learningPathCourses.learningPathId, pathIds));
  }

  async getLearningPathCourseOptions(
    language: SupportedLanguages = SUPPORTED_LANGUAGES.EN,
    dbInstance: DatabasePg = this.db,
  ) {
    const title = this.localizationService.getLocalizedSqlField(courses.title, language);

    return dbInstance
      .select({
        value: courses.id,
        label: title,
        imageUrl: courses.thumbnailS3Key,
      })
      .from(courses)
      .orderBy(title);
  }

  async getLearningPathCoursePreviews(
    learningPathIds: UUIDType[],
    studentId?: UUIDType,
    language?: SupportedLanguages,
    dbInstance: DatabasePg = this.db,
  ): Promise<LearningPathCoursePreviewGroup[]> {
    if (learningPathIds.length === 0) return [];

    const title = this.localizationService.getLocalizedSqlField(courses.title, language);
    const description = this.localizationService.getLocalizedSqlField(
      courses.description,
      language,
    );
    const currentPathCourse = alias(learningPathCourses, "current_path_course");
    const priorStudentCourses = alias(studentCourses, "prior_student_courses");

    const priorIncompleteCourseExists = dbInstance
      .select({ id: learningPathCourses.id })
      .from(learningPathCourses)
      .leftJoin(
        priorStudentCourses,
        and(
          eq(priorStudentCourses.courseId, learningPathCourses.courseId),
          studentId ? eq(priorStudentCourses.studentId, studentId) : sql`false`,
        ),
      )
      .where(
        and(
          eq(learningPathCourses.learningPathId, currentPathCourse.learningPathId),
          sql`${learningPathCourses.displayOrder} < ${currentPathCourse.displayOrder}`,
          isNull(priorStudentCourses.completedAt),
        ),
      );

    const isLocked = sql<boolean>`
      ${studentLearningPaths.id} IS NOT NULL
      AND ${learningPaths.sequenceEnabled}
      AND EXISTS (${priorIncompleteCourseExists})
    `;

    const progress = sql<ProgressStatus>`
      CASE
        WHEN ${isLocked} THEN 'blocked'
        WHEN ${studentCourses.completedAt} IS NOT NULL THEN 'completed'
        ELSE COALESCE(${studentCourses.progress}, 'not_started')
      END
    `;

    const previews = await dbInstance
      .select({
        learningPathId: currentPathCourse.learningPathId,
        courses: sql<LearningPathCoursePreviewGroup["courses"]>`
          COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'id', ${currentPathCourse.id},
                'learningPathId', ${currentPathCourse.learningPathId},
                'courseId', ${currentPathCourse.courseId},
                'displayOrder', ${currentPathCourse.displayOrder},
                'title', ${title},
                'description', ${description},
                'thumbnailUrl', ${courses.thumbnailS3Key},
                'courseChapterCount', ${courses.chapterCount},
                'progress', ${progress},
                'isLocked', ${isLocked},
                'completedAt', ${studentCourses.completedAt}
              )
              ORDER BY ${currentPathCourse.displayOrder}
            ),
            '[]'::jsonb
          )
        `,
      })
      .from(currentPathCourse)
      .innerJoin(learningPaths, eq(learningPaths.id, currentPathCourse.learningPathId))
      .innerJoin(courses, eq(courses.id, currentPathCourse.courseId))
      .leftJoin(
        studentCourses,
        and(
          eq(studentCourses.courseId, currentPathCourse.courseId),
          studentId ? eq(studentCourses.studentId, studentId) : sql`false`,
        ),
      )
      .leftJoin(
        studentLearningPaths,
        and(
          eq(studentLearningPaths.learningPathId, currentPathCourse.learningPathId),
          studentId ? eq(studentLearningPaths.studentId, studentId) : sql`false`,
        ),
      )
      .where(inArray(currentPathCourse.learningPathId, learningPathIds))
      .groupBy(currentPathCourse.learningPathId);

    return previews;
  }

  async getCoursesByIds(courseIds: UUIDType[], dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({
        id: courses.id,
      })
      .from(courses)
      .where(inArray(courses.id, courseIds));
  }

  async getMaxDisplayOrder(pathId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [result] = await dbInstance
      .select({
        maxDisplayOrder: sql<number>`COALESCE(MAX(${learningPathCourses.displayOrder}), 0)`,
      })
      .from(learningPathCourses)
      .where(eq(learningPathCourses.learningPathId, pathId));

    return result?.maxDisplayOrder ?? 0;
  }

  async insertLearningPathCourses(
    pathId: UUIDType,
    courseIds: UUIDType[],
    startOrder: number,
    tenantId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    if (courseIds.length === 0) return [];

    return dbInstance
      .insert(learningPathCourses)
      .values(
        courseIds.map((courseId, index) => ({
          learningPathId: pathId,
          courseId,
          displayOrder: startOrder + index + 1,
          tenantId,
        })),
      )
      .returning({
        id: learningPathCourses.id,
        learningPathId: learningPathCourses.learningPathId,
        courseId: learningPathCourses.courseId,
        displayOrder: learningPathCourses.displayOrder,
        createdAt: learningPathCourses.createdAt,
        updatedAt: learningPathCourses.updatedAt,
      });
  }

  async removeLearningPathCourse(
    pathId: UUIDType,
    courseId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [deletedCourse] = await dbInstance
      .delete(learningPathCourses)
      .where(
        and(
          eq(learningPathCourses.learningPathId, pathId),
          eq(learningPathCourses.courseId, courseId),
        ),
      )
      .returning({
        id: learningPathCourses.id,
        displayOrder: learningPathCourses.displayOrder,
      });

    return deletedCourse;
  }

  async shiftCoursesAfterRemoval(
    pathId: UUIDType,
    removedDisplayOrder: number,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(learningPathCourses)
      .set({
        displayOrder: sql`${learningPathCourses.displayOrder} - 1`,
      })
      .where(
        and(
          eq(learningPathCourses.learningPathId, pathId),
          sql`${learningPathCourses.displayOrder} > ${removedDisplayOrder}`,
        ),
      );
  }

  async temporarilyOffsetDisplayOrder(
    pathId: UUIDType,
    offset: number,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(learningPathCourses)
      .set({
        displayOrder: sql`${learningPathCourses.displayOrder} + ${offset}`,
      })
      .where(eq(learningPathCourses.learningPathId, pathId));
  }

  async setDisplayOrder(
    pathId: UUIDType,
    courseId: UUIDType,
    displayOrder: number,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(learningPathCourses)
      .set({ displayOrder })
      .where(
        and(
          eq(learningPathCourses.learningPathId, pathId),
          eq(learningPathCourses.courseId, courseId),
        ),
      );
  }
}
