import { type Static, Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

import type { Job } from "bullmq";

export const courseProgressRecountJobSchema = Type.Object({
  tenantId: UUIDSchema,
  courseId: UUIDSchema,
  chapterId: Type.Union([UUIDSchema, Type.Null()]),
  actorId: UUIDSchema,
  studentIds: Type.Optional(Type.Array(UUIDSchema)),
});

export type CourseProgressRecountJobData = Static<typeof courseProgressRecountJobSchema>;

/** The parts of a queued recount job the worker reads and updates. */
export type CourseProgressRecountJob = Pick<
  Job<CourseProgressRecountJobData>,
  "id" | "name" | "data" | "updateData"
>;
