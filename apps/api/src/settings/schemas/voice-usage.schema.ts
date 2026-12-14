import { Type, type Static } from "@sinclair/typebox";
export const voiceUsageSchema = Type.Object({
  period: Type.String(),
  baseMinutes: Type.Number(),
  adjustment: Type.Number(),
  total: Type.Number(),
  used: Type.Number(),
  remaining: Type.Number(),
  individualMinutes: Type.Number(),
  percent: Type.Number(),
  asOf: Type.Number(),
});
export type VoiceUsage = Static<typeof voiceUsageSchema>;
