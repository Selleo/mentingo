import { Type, type Static } from "@sinclair/typebox";

import { UUIDSchema, baseResponse } from "src/common";

const segment = Type.Object({
  startMs: Type.Integer({ minimum: 0, maximum: 86400000 }),
  endMs: Type.Integer({ minimum: 1, maximum: 86400000 }),
  text: Type.String({ minLength: 1, maxLength: 1000 }),
});
export const trackSchema = Type.Object({
  language: Type.String({ minLength: 1, maxLength: 50 }),
  segments: Type.Array(segment, { minItems: 1, maxItems: 20000 }),
  source: Type.Union([Type.Literal("ai"), Type.Literal("manual")]),
});
export const saveTranscriptSchema = Type.Object({
  revision: Type.Optional(UUIDSchema),
  track: trackSchema,
});
const transcriptSchema = Type.Object({
  status: Type.Union(
    ["missing", "waiting", "processing", "ready", "failed"].map((value) => Type.Literal(value)),
  ),
  revision: Type.Optional(UUIDSchema),
  track: Type.Optional(trackSchema),
  translations: Type.Optional(Type.Array(trackSchema, { maxItems: 2 })),
  translationStatus: Type.Optional(
    Type.Union([Type.Literal("processing"), Type.Literal("ready"), Type.Literal("failed")]),
  ),
  filename: Type.Optional(Type.String()),
  canGenerate: Type.Boolean(),
  shared: Type.Boolean(),
});
export const transcriptResponse = baseResponse(transcriptSchema);
export type TranscriptResponse = Static<typeof transcriptSchema>;
export type TranscriptTrack = Static<typeof trackSchema>;
export type SaveTranscript = Static<typeof saveTranscriptSchema>;
