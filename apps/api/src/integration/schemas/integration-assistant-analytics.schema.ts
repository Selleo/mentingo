import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

export const assistantInventorySchema = Type.Object({
  tenantId: UUIDSchema,
  more: Type.Boolean(),
  threads: Type.Array(
    Type.Object({
      id: UUIDSchema,
      actorId: Type.Union([UUIDSchema, Type.Null()]),
      activityAt: Type.String(),
      busy: Type.Boolean(),
    }),
  ),
});
export const assistantTurnsSchema = Type.Object({
  tenantId: UUIDSchema,
  threadId: UUIDSchema,
  turns: Type.Array(
    Type.Object({
      id: UUIDSchema,
      role: Type.String(),
      text: Type.String(),
      capabilities: Type.Union([
        Type.Object({
          tools: Type.Array(Type.String()),
          creatorDomains: Type.Array(Type.String()),
        }),
        Type.Null(),
      ]),
      handoff: Type.Union([Type.String(), Type.Null()]),
    }),
  ),
});
