import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

export const courseVersionSwitchedDataSchema = Type.Object({
  courseId: UUIDSchema,
  studentId: UUIDSchema,
  courseVersionId: UUIDSchema,
  major: Type.Integer({ minimum: 1 }),
  minor: Type.Integer({ minimum: 0 }),
  actorId: UUIDSchema,
});

export const courseVersionSwitchedEventSchema = Type.Object({
  courseVersionSwitchedData: courseVersionSwitchedDataSchema,
});
