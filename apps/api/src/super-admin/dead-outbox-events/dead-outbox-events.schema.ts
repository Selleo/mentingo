import { type Static, Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";
import { OUTBOX_FAILURE_REASONS } from "src/outbox/outbox.constants";

const MAX_REPLAYED_EVENTS = 100;

export const deadOutboxEventsSchema = Type.Array(
  Type.Object({
    id: UUIDSchema,
    eventType: Type.String(),
    failureReason: Type.Enum(OUTBOX_FAILURE_REASONS),
    tenantId: UUIDSchema,
    tenantName: Type.String(),
    createdAt: Type.String(),
    diedAt: Type.String(),
  }),
);

export const replayDeadOutboxEventsSchema = Type.Object({
  eventIds: Type.Array(UUIDSchema, { minItems: 1, maxItems: MAX_REPLAYED_EVENTS }),
});

export const replayedOutboxEventsSchema = Type.Object({
  replayedEventIds: Type.Array(UUIDSchema),
});

export type DeadOutboxEventsResponse = Static<typeof deadOutboxEventsSchema>;
export type ReplayDeadOutboxEventsBody = Static<typeof replayDeadOutboxEventsSchema>;
export type ReplayedOutboxEventsResponse = Static<typeof replayedOutboxEventsSchema>;
