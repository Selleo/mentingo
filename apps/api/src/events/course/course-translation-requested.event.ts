import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";
import { CourseTranslationJob } from "src/courses/languages/course-translation-job.types";
import { OutboxEvent } from "src/outbox/outbox.decorators";

const courseTranslationRequestedSchema = Type.Object({
  job: Type.Object({ tenantId: UUIDSchema, runId: UUIDSchema, dispatchId: UUIDSchema }),
});

@OutboxEvent({ payloadSchema: courseTranslationRequestedSchema })
export class CourseTranslationRequestedEvent {
  constructor(public readonly job: CourseTranslationJob) {}
}
