import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

export const courseVersionPublishedDataSchema = Type.Object({
  tenantId: UUIDSchema,
  courseId: UUIDSchema,
  courseVersionId: UUIDSchema,
  major: Type.Integer({ minimum: 1 }),
  minor: Type.Integer({ minimum: 0 }),
  actorId: UUIDSchema,
  publishedAt: Type.String(),
});

export const courseVersionPublishedEventSchema = Type.Object({
  courseVersionPublishedData: courseVersionPublishedDataSchema,
});
