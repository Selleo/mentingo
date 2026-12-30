import { type Static, Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

import type { Job } from "bullmq";

export const courseVersionSwitchJobSchema = Type.Object({
  tenantId: UUIDSchema,
  courseId: UUIDSchema,
  courseVersionId: UUIDSchema,
  actorId: UUIDSchema,
  studentIds: Type.Array(UUIDSchema),
});

export type CourseVersionSwitchJobData = Static<typeof courseVersionSwitchJobSchema>;

/** The parts of a queued forced switch job the worker reads and updates. */
export type CourseVersionSwitchJob = Pick<
  Job<CourseVersionSwitchJobData>,
  "id" | "name" | "data" | "updateData"
>;
