import { Inject, Injectable } from "@nestjs/common";
import { COURSE_VERSION_STATUSES } from "@repo/shared";
import { and, eq } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { MasterCourseService } from "src/courses/master-course/master-course.service";
import {
  BulkUpdateCourseCategoryEvent,
  CreateChapterEvent,
  CourseLanguageContentChangedEvent,
  CourseVersionPublishedEvent,
  CreateLessonEvent,
  DeleteChapterEvent,
  DeleteLessonEvent,
  UpdateChapterEvent,
  UpdateCourseEvent,
  UpdateLessonEvent,
} from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { DB } from "src/storage/db/db.providers";
import { chapters, courseVersions, lessons } from "src/storage/schema";

import type { OutboxEventsHandlerOf } from "src/outbox/outbox.types";

type SyncEvents =
  | BulkUpdateCourseCategoryEvent
  | UpdateCourseEvent
  | CourseVersionPublishedEvent
  | CourseLanguageContentChangedEvent
  | CreateChapterEvent
  | UpdateChapterEvent
  | DeleteChapterEvent
  | CreateLessonEvent
  | UpdateLessonEvent
  | DeleteLessonEvent;

const SyncEvents = [
  BulkUpdateCourseCategoryEvent,
  UpdateCourseEvent,
  CourseVersionPublishedEvent,
  CourseLanguageContentChangedEvent,
  CreateChapterEvent,
  UpdateChapterEvent,
  DeleteChapterEvent,
  CreateLessonEvent,
  UpdateLessonEvent,
  DeleteLessonEvent,
];

@Injectable()
@OutboxEventsHandler(...SyncEvents)
export class MasterCourseSyncHandler implements OutboxEventsHandlerOf<SyncEvents> {
  constructor(
    private readonly masterCourseService: MasterCourseService,
    @Inject(DB) private readonly db: DatabasePg,
  ) {}

  async handleOutboxEvent(event: SyncEvents) {
    if (event instanceof BulkUpdateCourseCategoryEvent) {
      await this.queueBulkCourseCategorySync(event);
      return;
    }

    const courseId = await this.resolveCourseId(event);
    if (!courseId) return;
    await this.masterCourseService.queueSyncForSourceCourse(courseId, event.constructor.name);
  }

  private async queueBulkCourseCategorySync(event: BulkUpdateCourseCategoryEvent): Promise<void> {
    const courseIds = [
      ...new Set(event.bulkUpdateCourseCategoryData.updates.map(({ courseId }) => courseId)),
    ];

    await Promise.all(
      courseIds.map((courseId) =>
        this.masterCourseService.queueSyncForSourceCourse(courseId, event.constructor.name),
      ),
    );
  }

  private async resolveCourseId(event: SyncEvents): Promise<string | null> {
    if (event instanceof UpdateCourseEvent) return event.courseUpdateData.courseId;
    if (event instanceof CourseVersionPublishedEvent) {
      return event.courseVersionPublishedData.courseId;
    }
    if (event instanceof CourseLanguageContentChangedEvent) {
      return this.courseIdIfVersionSyncs(event.courseLanguageContentChangedData);
    }

    if (
      event instanceof CreateChapterEvent ||
      event instanceof UpdateChapterEvent ||
      event instanceof DeleteChapterEvent
    ) {
      if (event instanceof DeleteChapterEvent) {
        return this.courseIdIfVersionSyncs(event.deleteChapterData);
      }

      const chapterId =
        event instanceof CreateChapterEvent
          ? event.chapterCreationData.chapterId
          : event.chapterUpdateData.chapterId;

      const [chapter] = await this.db
        .select({ courseId: chapters.courseId })
        .from(chapters)
        .innerJoin(courseVersions, eq(courseVersions.id, chapters.courseVersionId))
        .where(
          and(
            eq(chapters.id, chapterId),
            eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
          ),
        )
        .limit(1);
      return chapter?.courseId ?? null;
    }

    if (event instanceof DeleteLessonEvent) {
      return this.courseIdIfVersionSyncs(event.deleteLessonData);
    }
    let lessonId: string | null = null;
    if (event instanceof CreateLessonEvent) lessonId = event.lessonCreationData.lessonId;
    if (event instanceof UpdateLessonEvent) lessonId = event.lessonUpdateData.lessonId;
    if (!lessonId) return null;

    const [lesson] = await this.db
      .select({ courseId: chapters.courseId })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .innerJoin(courseVersions, eq(courseVersions.id, chapters.courseVersionId))
      .where(
        and(eq(lessons.id, lessonId), eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED)),
      )
      .limit(1);

    return lesson?.courseId ?? null;
  }

  private async courseIdIfVersionSyncs(change: {
    courseId: UUIDType;
    courseVersionId?: UUIDType;
  }): Promise<UUIDType | null> {
    const changeSyncs = await this.masterCourseService.isVersionChangeSyncedToCopies(
      change.courseVersionId,
    );
    return changeSyncs ? change.courseId : null;
  }
}
