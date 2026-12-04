import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

export const courseProgressRecountRequestedDataSchema = Type.Object({
  courseId: UUIDSchema,
  chapterId: Type.Union([UUIDSchema, Type.Null()]),
});

export const courseProgressRecountRequestedEventSchema = Type.Object({
  courseProgressRecountRequestedData: courseProgressRecountRequestedDataSchema,
});
