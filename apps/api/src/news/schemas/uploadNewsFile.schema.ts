import { RESOURCE_VISIBILITY } from "@repo/shared";
import { Type } from "@sinclair/typebox";

import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";

import type { Static } from "@sinclair/typebox";

export const uploadNewsFileSchema = Type.Object({
  file: Type.Optional(Type.String({ format: "binary", description: "File" })),
  language: supportedLanguagesSchema,
  title: Type.String(),
  description: Type.String(),
  visibility: Type.Optional(
    Type.Union([
      Type.Literal(RESOURCE_VISIBILITY.PUBLIC),
      Type.Literal(RESOURCE_VISIBILITY.PRIVATE),
    ]),
  ),
});

export type UploadNewsFile = Static<typeof uploadNewsFileSchema>;
