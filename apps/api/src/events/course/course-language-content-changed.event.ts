import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";
import { OutboxEvent } from "src/outbox/outbox.decorators";

import type { Static } from "@sinclair/typebox";

const courseLanguageContentChangedDataSchema = Type.Object({
  courseId: UUIDSchema,
  courseVersionId: UUIDSchema,
  language: supportedLanguagesSchema,
});

const courseLanguageContentChangedEventSchema = Type.Object({
  courseLanguageContentChangedData: courseLanguageContentChangedDataSchema,
});

export type CourseLanguageContentChangedData = Static<
  typeof courseLanguageContentChangedDataSchema
>;

/** A course version gained or lost a language, or had translations generated into it. */
@OutboxEvent({ payloadSchema: courseLanguageContentChangedEventSchema })
export class CourseLanguageContentChangedEvent {
  constructor(public readonly courseLanguageContentChangedData: CourseLanguageContentChangedData) {}
}
