import { OutboxEvent } from "src/outbox/outbox.decorators";

import {
  courseDraftDiscardedEventSchema,
  courseDraftStartedEventSchema,
  type courseDraftDataSchema,
} from "./course-draft.schema";

import type { Static } from "@sinclair/typebox";

export type CourseDraftData = Static<typeof courseDraftDataSchema>;

/** An editor started a draft of a course's next version. */
@OutboxEvent({ clearPayloadAfterDelivery: true, payloadSchema: courseDraftStartedEventSchema })
export class CourseDraftStartedEvent {
  constructor(public readonly courseDraftStartedData: CourseDraftData) {}
}

/** An editor discarded a course's draft. */
@OutboxEvent({ clearPayloadAfterDelivery: true, payloadSchema: courseDraftDiscardedEventSchema })
export class CourseDraftDiscardedEvent {
  constructor(public readonly courseDraftDiscardedData: CourseDraftData) {}
}
