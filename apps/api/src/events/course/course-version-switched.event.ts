import { OutboxEvent } from "src/outbox/outbox.decorators";

import {
  courseVersionSwitchedEventSchema,
  type courseVersionSwitchedDataSchema,
} from "./course-version-switched.schema";

import type { Static } from "@sinclair/typebox";

export type CourseVersionSwitchedData = Static<typeof courseVersionSwitchedDataSchema>;

/** An administrator moved a learner to a course's newest version. */
@OutboxEvent({ clearPayloadAfterDelivery: true, payloadSchema: courseVersionSwitchedEventSchema })
export class CourseVersionSwitchedEvent {
  constructor(public readonly courseVersionSwitchedData: CourseVersionSwitchedData) {}
}
