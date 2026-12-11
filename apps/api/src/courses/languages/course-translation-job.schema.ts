import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

import type { Static } from "@sinclair/typebox";

export const courseTranslationStatusSchema = Type.Union([
  Type.Object({
    dispatchId: UUIDSchema,
    status: Type.Union([
      Type.Literal("queued"),
      Type.Literal("running"),
      Type.Literal("completed"),
      Type.Literal("failed"),
    ]),
    completedFields: Type.Integer(),
    totalFields: Type.Integer(),
  }),
  Type.Null(),
]);

export type CourseTranslationStatus = Static<typeof courseTranslationStatusSchema>;
