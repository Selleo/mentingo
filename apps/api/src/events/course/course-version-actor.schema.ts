import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

import type { ActorUserType } from "src/common/types/actor-user.type";

/** The administrator behind a course version change, as activity logs record them. */
export const courseVersionActorSchema = Type.Unsafe<ActorUserType>(
  Type.Object({
    userId: UUIDSchema,
    email: Type.String(),
    roleSlugs: Type.Array(Type.String()),
    permissions: Type.Array(Type.String()),
    tenantId: UUIDSchema,
    isSupportMode: Type.Optional(Type.Boolean()),
    supportSessionId: Type.Optional(UUIDSchema),
    originalUserId: Type.Optional(UUIDSchema),
    originalUserEmail: Type.Optional(Type.String()),
    originalTenantId: Type.Optional(UUIDSchema),
    targetUserId: Type.Optional(UUIDSchema),
    iat: Type.Optional(Type.Number()),
    exp: Type.Optional(Type.Number()),
  }),
);
