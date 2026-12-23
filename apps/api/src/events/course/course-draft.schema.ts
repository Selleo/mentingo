import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

import { courseVersionActorSchema } from "./course-version-actor.schema";

export const courseDraftDataSchema = Type.Object({
  courseId: UUIDSchema,
  courseVersionId: UUIDSchema,
  actor: courseVersionActorSchema,
});

export const courseDraftStartedEventSchema = Type.Object({
  courseDraftStartedData: courseDraftDataSchema,
});

export const courseDraftDiscardedEventSchema = Type.Object({
  courseDraftDiscardedData: courseDraftDataSchema,
});
