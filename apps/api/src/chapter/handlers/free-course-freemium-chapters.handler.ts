import { Injectable } from "@nestjs/common";

import { UnregisteredUserCoursesAccessDisabledEvent } from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";

import { AdminChapterRepository } from "../repositories/adminChapter.repository";

import type { OutboxEventsHandlerOf } from "src/outbox/outbox.types";

@Injectable()
@OutboxEventsHandler(UnregisteredUserCoursesAccessDisabledEvent)
export class FreeCourseFreemiumChaptersHandler
  implements OutboxEventsHandlerOf<UnregisteredUserCoursesAccessDisabledEvent>
{
  constructor(private readonly adminChapterRepository: AdminChapterRepository) {}

  /** Free courses stop exposing chapters to visitors once visitor course access is turned off. */
  async handleOutboxEvent() {
    await this.adminChapterRepository.withdrawFreeCourseFreemiumChapters();
  }
}
