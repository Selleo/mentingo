import { Injectable } from "@nestjs/common";
import { match, P } from "ts-pattern";

import { CourseProgressRecountRequestedEvent, DeleteChapterEvent } from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { dbAls } from "src/storage/db/db-als.store";
import { CourseProgressRecountService } from "src/studentLessonProgress/services/course-progress-recount.service";

import type { OutboxDeliveryContext, OutboxEventsHandlerOf } from "src/outbox/outbox.types";

type CourseContentRemovedEvent = DeleteChapterEvent | CourseProgressRecountRequestedEvent;

/** Hands learner progress recounts after content removal to the course progress queue. */
@Injectable()
@OutboxEventsHandler(DeleteChapterEvent, CourseProgressRecountRequestedEvent)
export class CourseProgressRecountHandler
  implements OutboxEventsHandlerOf<CourseContentRemovedEvent>
{
  constructor(private readonly courseProgressRecountService: CourseProgressRecountService) {}

  async handleOutboxEvent(event: CourseContentRemovedEvent, { eventId }: OutboxDeliveryContext) {
    const tenantId = dbAls.getStore()?.tenantId;

    if (!tenantId) throw new Error("Course progress recount requires a tenant context");

    const recountScope = match(event)
      .with(P.instanceOf(DeleteChapterEvent), ({ deleteChapterData }) => ({
        courseId: deleteChapterData.courseId,
        chapterId: null,
        actorId: deleteChapterData.actor.userId,
      }))
      .with(
        P.instanceOf(CourseProgressRecountRequestedEvent),
        ({ courseProgressRecountRequestedData }) => courseProgressRecountRequestedData,
      )
      .exhaustive();

    await this.courseProgressRecountService.requestCourseProgressRecount(recountScope, {
      tenantId,
      eventId,
    });
  }
}
