import { Inject, Injectable } from "@nestjs/common";
import { LESSON_EDITING_SOCKET_EVENTS } from "@repo/shared";

import {
  CourseDraftDiscardedEvent,
  CourseDraftStartedEvent,
  CourseVersionPublishedEvent,
  DeleteLessonEvent,
  UpdateLessonEvent,
} from "src/events";
import { SearchIndexService } from "src/global-search/search-index.service";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { REALTIME_PUBLISHER, type RealtimePublisher } from "src/websocket/realtime.publisher";

import { courseEditingRoom, lessonEditingRoom } from "./lesson-editing.rooms";
import { AdminLessonRepository } from "./repositories/adminLesson.repository";

import type { OutboxEventsHandlerOf } from "src/outbox/outbox.types";

type EditingEvent =
  | CourseDraftDiscardedEvent
  | CourseDraftStartedEvent
  | CourseVersionPublishedEvent
  | DeleteLessonEvent
  | UpdateLessonEvent;

@Injectable()
@OutboxEventsHandler(
  CourseDraftDiscardedEvent,
  CourseDraftStartedEvent,
  CourseVersionPublishedEvent,
  DeleteLessonEvent,
  UpdateLessonEvent,
)
export class LessonEditingHandler implements OutboxEventsHandlerOf<EditingEvent> {
  constructor(
    @Inject(REALTIME_PUBLISHER) private readonly realtimePublisher: RealtimePublisher,
    private readonly searchIndexService: SearchIndexService,
    private readonly adminLessonRepository: AdminLessonRepository,
  ) {}

  async handleOutboxEvent(event: EditingEvent) {
    if (event instanceof DeleteLessonEvent) {
      const { actor, lessonId } = event.deleteLessonData;
      this.realtimePublisher.emitToRoom(
        LESSON_EDITING_SOCKET_EVENTS.UPDATED,
        lessonEditingRoom(actor.tenantId, lessonId),
        { lessonId },
      );
      return;
    }
    if (event instanceof UpdateLessonEvent) {
      const { actor, lessonId, inline, updatedLessonData } = event.lessonUpdateData;
      this.realtimePublisher.emitToRoom(
        LESSON_EDITING_SOCKET_EVENTS.UPDATED,
        lessonEditingRoom(actor.tenantId, lessonId),
        {
          lessonId,
          revision: inline?.revision,
        },
      );
      if (inline) {
        // A newer save may already have superseded this outbox row. Its event
        // will index the final content. Never reindex a discarded lesson.
        const [current] = await this.adminLessonRepository.getLesson(lessonId, inline.language);
        if (
          current &&
          (current.contentRevision === inline.revision ||
            (current.title === updatedLessonData?.title &&
              current.description === updatedLessonData?.description))
        ) {
          await this.searchIndexService.refreshLesson(lessonId);
        }
      }
      return;
    }
    const { courseId, actor } = this.versionChange(event);
    this.realtimePublisher.emitToRoom(
      LESSON_EDITING_SOCKET_EVENTS.VERSION_CHANGED,
      courseEditingRoom(actor.tenantId, courseId),
      { courseId },
    );
  }

  private versionChange(event: Exclude<EditingEvent, UpdateLessonEvent | DeleteLessonEvent>) {
    if (event instanceof CourseDraftStartedEvent) return event.courseDraftStartedData;
    if (event instanceof CourseDraftDiscardedEvent) return event.courseDraftDiscardedData;
    return event.courseVersionPublishedData;
  }
}
