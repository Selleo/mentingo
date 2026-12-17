import { Injectable } from "@nestjs/common";
import { COURSE_STATUSES } from "@repo/shared";

import { BulkUpdateCourseStatusEvent, CreateCourseEvent, UpdateCourseEvent } from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";

import { NewPublicCourseNotificationService } from "./new-public-course-notification.service";

import type { PublishedCourse } from "./new-public-course-notification.types";
import type { CourseActivityLogSnapshot } from "src/activity-logs/types";
import type { OutboxEventsHandlerOf } from "src/outbox/outbox.types";

type CourseStatusChangeEvent = CreateCourseEvent | UpdateCourseEvent | BulkUpdateCourseStatusEvent;

@Injectable()
@OutboxEventsHandler(CreateCourseEvent, UpdateCourseEvent, BulkUpdateCourseStatusEvent)
export class NewPublicCourseNotificationHandler
  implements OutboxEventsHandlerOf<CourseStatusChangeEvent>
{
  constructor(
    private readonly newPublicCourseNotificationService: NewPublicCourseNotificationService,
  ) {}

  async handleOutboxEvent(event: CourseStatusChangeEvent) {
    for (const publishedCourse of this.findCoursesThatBecamePublic(event)) {
      await this.newPublicCourseNotificationService.notifyLearnersAboutNewPublicCourse(
        publishedCourse,
      );
    }
  }

  private findCoursesThatBecamePublic(event: CourseStatusChangeEvent): PublishedCourse[] {
    if (event instanceof CreateCourseEvent) {
      const { courseId, actor, createdCourse } = event.courseCreationData;

      return this.isPublic(createdCourse) ? [{ courseId, publisherId: actor.userId }] : [];
    }

    if (event instanceof UpdateCourseEvent) {
      const { courseId, actor, previousCourseData, updatedCourseData } = event.courseUpdateData;

      return this.becamePublic(previousCourseData, updatedCourseData)
        ? [{ courseId, publisherId: actor.userId }]
        : [];
    }

    const { actor, updates } = event.bulkUpdateCourseStatusData;

    return updates
      .filter(({ previousCourseData, updatedCourseData }) =>
        this.becamePublic(previousCourseData, updatedCourseData),
      )
      .map(({ courseId }) => ({ courseId, publisherId: actor.userId }));
  }

  /**
   * A missing previous snapshot tells nothing about the earlier state, so it never counts as a
   * transition. Unarchiving a published course makes it public too.
   */
  private becamePublic(
    previousCourse: CourseActivityLogSnapshot | null,
    updatedCourse: CourseActivityLogSnapshot | null,
  ): boolean {
    return (
      previousCourse !== null && !this.isPublic(previousCourse) && this.isPublic(updatedCourse)
    );
  }

  private isPublic(course: CourseActivityLogSnapshot | null): boolean {
    return course?.status === COURSE_STATUSES.PUBLISHED && !course.isArchived;
  }
}
