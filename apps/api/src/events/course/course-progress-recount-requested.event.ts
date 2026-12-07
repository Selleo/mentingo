import { OutboxEvent } from "src/outbox/outbox.decorators";

import {
  courseProgressRecountRequestedEventSchema,
  type courseProgressRecountRequestedDataSchema,
} from "./course-progress-recount-requested.schema";

import type { Static } from "@sinclair/typebox";

export type CourseProgressRecountRequestedData = Static<
  typeof courseProgressRecountRequestedDataSchema
>;

/**
 * Course content was removed, so learners' stored progress must be recounted: one chapter when a
 * lesson was removed from it, or the whole course when chapters were removed (`chapterId` null).
 * `actorId` is the user who removed the content; progress events the recount causes name them.
 */
@OutboxEvent({ payloadSchema: courseProgressRecountRequestedEventSchema })
export class CourseProgressRecountRequestedEvent {
  constructor(
    public readonly courseProgressRecountRequestedData: CourseProgressRecountRequestedData,
  ) {}
}
