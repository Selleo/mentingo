import { Type, type Static } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";
import { OutboxEvent } from "src/outbox/outbox.decorators";

export const thresholdSchema = Type.Object({
  eventId: UUIDSchema,
  type: Type.Literal("entitlement.threshold_reached"),
  feature: Type.Literal("voice_mentor"),
  threshold: Type.Union([Type.Literal(80), Type.Literal(100)]),
  usedSeconds: Type.Number({ minimum: 0 }),
  totalSeconds: Type.Number({ minimum: 0 }),
  trial: Type.Optional(Type.Boolean()),
  occurredAt: Type.String({ format: "date-time" }),
});
export const thresholdResponseSchema = Type.Object({
  recipients: Type.Array(Type.Object({ email: Type.String(), language: Type.String() })),
});
export type ThresholdResponse = Static<typeof thresholdResponseSchema>;
export type Threshold = Static<typeof thresholdSchema>;
@OutboxEvent({
  payloadSchema: Type.Object({
    data: Type.Object({ tenantId: UUIDSchema, alert: thresholdSchema }),
  }),
})
export class VoiceThresholdEvent {
  constructor(public readonly data: { tenantId: string; alert: Threshold }) {}
}
@OutboxEvent({ payloadSchema: Type.Object({ tenantId: UUIDSchema }) })
export class CapacityChangedEvent {
  constructor(public readonly tenantId: string) {}
}
