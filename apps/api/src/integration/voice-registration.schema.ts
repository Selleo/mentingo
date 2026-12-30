import { type Static, Type } from "@sinclair/typebox";

export const voiceRegistrationSchema = Type.Object(
  { origin: Type.String({ minLength: 1, maxLength: 2048 }) },
  { additionalProperties: false },
);

export const voiceRegistrationResponseSchema = Type.Object({
  version: Type.Number(),
  algorithm: Type.String(),
  keyId: Type.String(),
  publicKey: Type.String(),
});
export type VoiceRegistrationResponse = Static<typeof voiceRegistrationResponseSchema>;
