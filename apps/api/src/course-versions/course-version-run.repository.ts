import { Inject, Injectable } from "@nestjs/common";
import {
  COURSE_ENROLLMENT,
  COURSE_LEARNING_STATE_KINDS,
  type CourseLearningStateCloseReason,
} from "@repo/shared";
import { and, eq, inArray, isNull, ne, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { DatabasePg, type UUIDType } from "src/common";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import {
  chapters,
  courseLearningStates,
  courses,
  courseVersions,
  studentCourses,
  studentLessonProgress,
  users,
} from "src/storage/schema";

import type {
  CourseVersionRunInsert,
  LearnersInProgressQuery,
  SwitchNotificationQuery,
} from "./course-version.types";

/** Learners' runs through course versions and the progress that belongs to them. */
@Injectable()
export class CourseVersionRunRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async findOpenRuns(courseId: UUIDType, studentId: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({
        id: courseLearningStates.id,
        kind: courseLearningStates.kind,
        courseVersionId: courseLearningStates.courseVersionId,
        completedAt: courseLearningStates.completedAt,
        previousStateId: courseLearningStates.previousStateId,
        major: courseVersions.major,
        minor: courseVersions.minor,
      })
      .from(courseLearningStates)
      .innerJoin(courseVersions, eq(courseVersions.id, courseLearningStates.courseVersionId))
      .where(
        and(
          eq(courseLearningStates.courseId, courseId),
          eq(courseLearningStates.studentId, studentId),
          ne(courseLearningStates.kind, COURSE_LEARNING_STATE_KINDS.CLOSED),
        ),
      );
  }

  async hasActiveEnrollment(
    courseId: UUIDType,
    studentId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [enrollment] = await dbInstance
      .select({ id: studentCourses.id })
      .from(studentCourses)
      .where(
        and(
          eq(studentCourses.courseId, courseId),
          eq(studentCourses.studentId, studentId),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
        ),
      );

    return Boolean(enrollment);
  }

  async closeRun(
    runId: UUIDType,
    closeReason: CourseLearningStateCloseReason,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(courseLearningStates)
      .set({
        kind: COURSE_LEARNING_STATE_KINDS.CLOSED,
        closedAt: sql`now()`,
        closeReason,
      })
      .where(eq(courseLearningStates.id, runId));
  }

  async insertRun(run: CourseVersionRunInsert, dbInstance: DatabasePg = this.db) {
    const [createdRun] = await dbInstance
      .insert(courseLearningStates)
      .values(run)
      .returning({ id: courseLearningStates.id });

    return createdRun;
  }

  async findRunLessonProgress(
    runId: UUIDType,
    lessonIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (!lessonIds.length) return [];

    return dbInstance
      .select()
      .from(studentLessonProgress)
      .where(
        and(
          eq(studentLessonProgress.learningStateId, runId),
          inArray(studentLessonProgress.lessonId, lessonIds),
        ),
      );
  }

  async insertLessonProgress(
    progressRows: (typeof studentLessonProgress.$inferInsert)[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (!progressRows.length) return;

    await dbInstance.insert(studentLessonProgress).values(progressRows);
  }

  async findChaptersOfVersion(courseVersionId: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({ id: chapters.id, lessonCount: chapters.lessonCount })
      .from(chapters)
      .where(eq(chapters.courseVersionId, courseVersionId));
  }

  /**
   * Enrolled learners still working through an older version: an open repetition, or a current
   * run that is not completed and has no repetition on top of it.
   */
  async findLearnersInProgressOnOlderVersions(
    { courseId, newestVersionId, studentIds }: LearnersInProgressQuery,
    dbInstance: DatabasePg = this.db,
  ) {
    const repetitionRun = alias(courseLearningStates, "repetition_run");
    const learners = await dbInstance
      .selectDistinct({ studentId: courseLearningStates.studentId })
      .from(courseLearningStates)
      .innerJoin(
        studentCourses,
        and(
          eq(studentCourses.courseId, courseLearningStates.courseId),
          eq(studentCourses.studentId, courseLearningStates.studentId),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
        ),
      )
      .where(
        and(
          eq(courseLearningStates.courseId, courseId),
          ne(courseLearningStates.courseVersionId, newestVersionId),
          studentIds ? inArray(courseLearningStates.studentId, studentIds) : undefined,
          or(
            eq(courseLearningStates.kind, COURSE_LEARNING_STATE_KINDS.REPETITION),
            and(
              eq(courseLearningStates.kind, COURSE_LEARNING_STATE_KINDS.CURRENT),
              isNull(courseLearningStates.completedAt),
              notExists(
                dbInstance
                  .select({ id: repetitionRun.id })
                  .from(repetitionRun)
                  .where(
                    and(
                      eq(repetitionRun.courseId, courseLearningStates.courseId),
                      eq(repetitionRun.studentId, courseLearningStates.studentId),
                      eq(repetitionRun.kind, COURSE_LEARNING_STATE_KINDS.REPETITION),
                    ),
                  ),
              ),
            ),
          ),
        ),
      );

    return learners.map(({ studentId }) => studentId);
  }

  async findSwitchNotificationData(
    { studentId, courseId, language }: SwitchNotificationQuery,
    dbInstance: DatabasePg = this.db,
  ) {
    const [notificationData] = await dbInstance
      .select({
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        courseName: this.localizationService.getLocalizedSqlField(courses.title, language),
      })
      .from(users)
      .innerJoin(courses, eq(courses.id, courseId))
      .where(eq(users.id, studentId));

    return notificationData;
  }
}
