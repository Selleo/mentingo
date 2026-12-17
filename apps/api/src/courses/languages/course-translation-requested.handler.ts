import { Injectable } from "@nestjs/common";

import { CourseTranslationRequestedEvent } from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { QUEUE_NAMES, QueueService } from "src/queue";

import {
  COURSE_TRANSLATION_BACKOFF,
  COURSE_TRANSLATION_JOB,
  COURSE_TRANSLATION_RETRY_LIMIT,
} from "./course-translation-job.types";

@Injectable()
@OutboxEventsHandler(CourseTranslationRequestedEvent)
export class CourseTranslationRequestedHandler {
  constructor(private readonly queueService: QueueService) {}

  async handleOutboxEvent({ job }: CourseTranslationRequestedEvent) {
    await this.queueService.enqueue(QUEUE_NAMES.COURSE_TRANSLATION, COURSE_TRANSLATION_JOB, job, {
      jobId: job.dispatchId,
      attempts: COURSE_TRANSLATION_RETRY_LIMIT,
      backoff: { type: COURSE_TRANSLATION_BACKOFF },
      removeOnComplete: { age: 3600 },
      removeOnFail: { age: 86400 },
    });
  }
}
