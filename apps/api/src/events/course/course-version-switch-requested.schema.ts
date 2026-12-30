import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

import { courseVersionActorSchema } from "./course-version-actor.schema";

export const courseVersionSwitchRequestedDataSchema = Type.Object({
  courseId: UUIDSchema,
  courseVersionId: UUIDSchema,
  actor: courseVersionActorSchema,
  studentIds: Type.Array(UUIDSchema),
});

export const courseVersionSwitchRequestedEventSchema = Type.Object({
  courseVersionSwitchRequestedData: courseVersionSwitchRequestedDataSchema,
});
