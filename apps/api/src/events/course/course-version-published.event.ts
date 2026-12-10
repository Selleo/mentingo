import { OutboxEvent } from "src/outbox/outbox.decorators";

import {
  courseVersionPublishedEventSchema,
  type courseVersionPublishedDataSchema,
} from "./course-version-published.schema";

import type { Static } from "@sinclair/typebox";

export type CourseVersionPublishedData = Static<typeof courseVersionPublishedDataSchema>;

/** A course's draft became its new current version. */
@OutboxEvent({ clearPayloadAfterDelivery: false, payloadSchema: courseVersionPublishedEventSchema })
export class CourseVersionPublishedEvent {
  constructor(public readonly courseVersionPublishedData: CourseVersionPublishedData) {}
}
