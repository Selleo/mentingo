import { type Static, Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";
import { lessonWriteGuardSchema } from "src/lesson/lesson.schema";

export const createScormLessonSchema = Type.Object({
  chapterId: UUIDSchema,
  writeGuard: Type.Optional(lessonWriteGuardSchema),
  title: Type.String(),
  language: supportedLanguagesSchema,
});

export type CreateScormLessonBody = Static<typeof createScormLessonSchema>;

export const attachScormLessonPackageSchema = Type.Object({
  writeGuard: Type.Optional(lessonWriteGuardSchema),
  title: Type.String(),
  language: supportedLanguagesSchema,
});

export type AttachScormLessonPackageBody = Static<typeof attachScormLessonPackageSchema>;
