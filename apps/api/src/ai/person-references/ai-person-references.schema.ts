import { Type, type Static } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

import type { PermissionKey } from "@repo/shared";

export const personSurface = Type.Union([
  Type.Literal("assistant"),
  Type.Literal("courses"),
  Type.Literal("competencies"),
  Type.Literal("automations"),
]);
export type PersonSurface = Static<typeof personSurface>;
export const personSearchQuery = Type.String({ minLength: 1, maxLength: 100 });
export const personCandidate = Type.Object({
  id: UUIDSchema,
  displayName: Type.String(),
  description: Type.Optional(Type.String()),
});
export const selectedPerson = Type.Object({
  ref: Type.String(),
  displayName: Type.String(),
  description: Type.Optional(Type.String()),
});
export const messageMentions = Type.Array(Type.Pick(selectedPerson, ["ref", "displayName"]));
export const bindPerson = Type.Object(
  { surface: personSurface, scopeId: UUIDSchema, userId: UUIDSchema },
  { additionalProperties: false },
);
export type BindPerson = Static<typeof bindPerson>;

export type PersonReferenceActor = {
  tenantId: string;
  userId: string;
  permissions: PermissionKey[];
};
