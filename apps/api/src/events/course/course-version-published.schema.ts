import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";
import { COURSE_VERSION_CHANGE_KINDS } from "src/course-versions/comparison/course-version-comparison.constants";

import { courseVersionActorSchema } from "./course-version-actor.schema";

export const courseVersionPublishedDataSchema = Type.Object({
  tenantId: UUIDSchema,
  courseId: UUIDSchema,
  courseVersionId: UUIDSchema,
  major: Type.Integer({ minimum: 1 }),
  minor: Type.Integer({ minimum: 0 }),
  publicationKind: Type.Union([
    Type.Literal(COURSE_VERSION_CHANGE_KINDS.STRUCTURAL),
    Type.Literal(COURSE_VERSION_CHANGE_KINDS.WORDING),
  ]),
  actor: courseVersionActorSchema,
  publishedAt: Type.String(),
});

export const courseVersionPublishedEventSchema = Type.Object({
  courseVersionPublishedData: courseVersionPublishedDataSchema,
});
