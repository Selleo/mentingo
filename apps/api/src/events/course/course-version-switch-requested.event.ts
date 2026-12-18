import { OutboxEvent } from "src/outbox/outbox.decorators";

import {
  courseVersionSwitchRequestedEventSchema,
  type courseVersionSwitchRequestedDataSchema,
} from "./course-version-switch-requested.schema";

import type { Static } from "@sinclair/typebox";

export type CourseVersionSwitchRequestedData = Static<
  typeof courseVersionSwitchRequestedDataSchema
>;

/** An administrator asked to move learners in progress to a course's newest version. */
@OutboxEvent({
  clearPayloadAfterDelivery: true,
  payloadSchema: courseVersionSwitchRequestedEventSchema,
})
export class CourseVersionSwitchRequestedEvent {
  constructor(public readonly courseVersionSwitchRequestedData: CourseVersionSwitchRequestedData) {}
}
