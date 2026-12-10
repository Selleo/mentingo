import { Inject, Injectable } from "@nestjs/common";
import { COURSE_VERSION_STATUSES, SCORM_PACKAGE_ENTITY_TYPE } from "@repo/shared";
import { and, count, desc, eq, inArray, or, sql } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { DB } from "src/storage/db/db.providers";
import {
  assessmentQuestions,
  assessments,
  chapters,
  courseLearningStates,
  courses,
  courseVersions,
  lessons,
  resourceEntity,
  resources,
  scormPackages,
} from "src/storage/schema";

import { chaptersOfCourseVersion, COURSE_VERSION_VIEWERS } from "./course-version.sql";

import type { DraftVersionPublication, PublishedCourseVersionInsert } from "./course-version.types";

@Injectable()
export class CourseVersionRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async insertPublishedVersion(
    { courseId, major, minor, publishedById }: PublishedCourseVersionInsert,
    dbInstance: DatabasePg = this.db,
  ) {
    const [createdVersion] = await dbInstance
      .insert(courseVersions)
      .values({
        courseId,
        status: COURSE_VERSION_STATUSES.PUBLISHED,
        major,
        minor,
        publishedById,
        publishedAt: sql`CURRENT_TIMESTAMP`,
      })
      .returning({ id: courseVersions.id });

    return createdVersion;
  }

  async findLatestPublishedVersionId(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [latestVersion] = await dbInstance
      .select({ id: courseVersions.id })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
        ),
      )
      .orderBy(desc(courseVersions.major))
      .limit(1);

    return latestVersion?.id;
  }

  async findDraftVersionId(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [draftVersion] = await dbInstance
      .select({ id: courseVersions.id })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.DRAFT),
        ),
      );

    return draftVersion?.id;
  }

  async findVersionById(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [version] = await dbInstance
      .select(this.versionSummaryColumns())
      .from(courseVersions)
      .where(eq(courseVersions.id, versionId));

    return version;
  }

  async findVersionOfChapter(chapterId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [version] = await dbInstance
      .select(this.versionSummaryColumns())
      .from(chapters)
      .innerJoin(courseVersions, eq(courseVersions.id, chapters.courseVersionId))
      .where(eq(chapters.id, chapterId));

    return version;
  }

  async findVersionOfLesson(lessonId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [version] = await dbInstance
      .select(this.versionSummaryColumns())
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .innerJoin(courseVersions, eq(courseVersions.id, chapters.courseVersionId))
      .where(eq(lessons.id, lessonId));

    return version;
  }

  async hasLearnerRuns(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [learnerRun] = await dbInstance
      .select({ id: courseLearningStates.id })
      .from(courseLearningStates)
      .where(eq(courseLearningStates.courseVersionId, versionId))
      .limit(1);

    return Boolean(learnerRun);
  }

  async lockCourse(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [course] = await dbInstance
      .select(this.versionedCourseColumns())
      .from(courses)
      .where(eq(courses.id, courseId))
      .for("update");

    return course;
  }

  async findCourseVersioningSubject(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [course] = await dbInstance
      .select(this.versionedCourseColumns())
      .from(courses)
      .where(eq(courses.id, courseId));

    return course;
  }

  async findLatestPublishedVersion(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [latestVersion] = await dbInstance
      .select({
        id: courseVersions.id,
        major: courseVersions.major,
        minor: courseVersions.minor,
        publishedAt: courseVersions.publishedAt,
      })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
        ),
      )
      .orderBy(desc(courseVersions.major))
      .limit(1);

    return latestVersion;
  }

  async findDraftVersion(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [draftVersion] = await dbInstance
      .select({ id: courseVersions.id, createdAt: courseVersions.createdAt })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.DRAFT),
        ),
      );

    return draftVersion;
  }

  async insertDraftVersion(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [draftVersion] = await dbInstance
      .insert(courseVersions)
      .values({ courseId, status: COURSE_VERSION_STATUSES.DRAFT })
      .returning({ id: courseVersions.id });

    return draftVersion;
  }

  async publishDraftVersion(
    { versionId, major, publishedById, notes }: DraftVersionPublication,
    dbInstance: DatabasePg = this.db,
  ) {
    const [publishedVersion] = await dbInstance
      .update(courseVersions)
      .set({
        status: COURSE_VERSION_STATUSES.PUBLISHED,
        major,
        minor: 0,
        publishedById,
        publishedAt: sql`CURRENT_TIMESTAMP`,
        notes,
      })
      .where(
        and(
          eq(courseVersions.id, versionId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.DRAFT),
        ),
      )
      .returning({
        id: courseVersions.id,
        major: courseVersions.major,
        minor: courseVersions.minor,
        publishedAt: courseVersions.publishedAt,
      });

    return publishedVersion;
  }

  async deleteVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance.delete(courseVersions).where(eq(courseVersions.id, versionId));
  }

  /** The version's own resource rows; the stored files they point at are shared and stay. */
  async archiveResourcesOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    const versionLessonIds = this.versionLessonIds(versionId, dbInstance);
    const versionQuestionIds = dbInstance
      .select({ id: assessmentQuestions.id })
      .from(assessmentQuestions)
      .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
      .where(inArray(assessments.lessonId, versionLessonIds));
    const versionResourceIds = dbInstance
      .select({ id: resourceEntity.resourceId })
      .from(resourceEntity)
      .where(
        or(
          inArray(resourceEntity.entityId, versionLessonIds),
          inArray(resourceEntity.entityId, versionQuestionIds),
        ),
      );

    await dbInstance
      .update(resources)
      .set({ archived: true })
      .where(inArray(resources.id, versionResourceIds));
  }

  /** Removes the version's SCORM package rows; the stored packages are shared and stay. */
  async deleteScormPackagesOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance
      .delete(scormPackages)
      .where(
        and(
          eq(scormPackages.entityType, SCORM_PACKAGE_ENTITY_TYPE.LESSON),
          inArray(scormPackages.entityId, this.versionLessonIds(versionId, dbInstance)),
        ),
      );
  }

  async refreshCourseChapterCount(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const publishedChapterCount = dbInstance
      .select({ value: count() })
      .from(chapters)
      .where(chaptersOfCourseVersion(courseId, COURSE_VERSION_VIEWERS.PUBLISHED));

    await dbInstance
      .update(courses)
      .set({ chapterCount: sql<number>`(${publishedChapterCount})` })
      .where(eq(courses.id, courseId));
  }

  async findLessonIdsOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    const versionLessons = await this.versionLessonIds(versionId, dbInstance);

    return versionLessons.map(({ id }) => id);
  }

  private versionLessonIds(versionId: UUIDType, dbInstance: DatabasePg) {
    return dbInstance
      .select({ id: lessons.id })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(eq(chapters.courseVersionId, versionId));
  }

  private versionedCourseColumns() {
    return {
      id: courses.id,
      authorId: courses.authorId,
      courseType: courses.courseType,
      originType: courses.originType,
    };
  }

  private versionSummaryColumns() {
    return {
      id: courseVersions.id,
      courseId: courseVersions.courseId,
      status: courseVersions.status,
      major: courseVersions.major,
    };
  }
}
