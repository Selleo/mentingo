import { Type, type Static } from "@sinclair/typebox";
const pendingRequestSchema = Type.Object(
  {
    period: Type.String({ pattern: "^(trial|[0-9]{4}-(0[1-9]|1[0-2]))$" }),
    poolHours: Type.Integer({ minimum: 0, maximum: 10000 }),
    personMinutes: Type.Integer({ minimum: 0, maximum: 600000 }),
  },
  { additionalProperties: false },
);
export const voiceTimeRequestSchema = Type.Object(
  {
    period: pendingRequestSchema.properties.period,
    poolHours: Type.Integer({ minimum: 1, maximum: 10000 }),
    customerNote: Type.Optional(Type.String({ maxLength: 500 })),
  },
  { additionalProperties: false },
);
export type VoiceTimeRequest = Static<typeof voiceTimeRequestSchema>;

export const voiceUsageSchema = Type.Object({
  period: Type.String(),
  baseMinutes: Type.Number(),
  adjustment: Type.Number(),
  total: Type.Number(),
  used: Type.Number(),
  remaining: Type.Number(),
  individualMinutes: Type.Number(),
  percent: Type.Number(),
  pendingRequest: Type.Optional(pendingRequestSchema),
  asOf: Type.Number(),
});
export type VoiceUsage = Static<typeof voiceUsageSchema>;
