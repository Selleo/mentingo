import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";

import type { Static } from "@sinclair/typebox";

export const COURSE_VERSION_NOTES_MAX_LENGTH = 2000;

export const courseVersionNumberSchema = Type.Object({
  id: UUIDSchema,
  major: Type.Integer(),
  minor: Type.Integer(),
  publishedAt: Type.String(),
});

export const courseVersionOverviewSchema = Type.Object({
  courseId: UUIDSchema,
  versioningEnabled: Type.Boolean(),
  currentVersion: courseVersionNumberSchema,
  draft: Type.Union([Type.Object({ id: UUIDSchema, createdAt: Type.String() }), Type.Null()]),
  learnersStarted: Type.Boolean(),
  draftRequired: Type.Boolean(),
});

export const publishCourseDraftSchema = Type.Object({
  notes: Type.Optional(Type.String({ maxLength: COURSE_VERSION_NOTES_MAX_LENGTH })),
});

export type CourseVersionNumber = Static<typeof courseVersionNumberSchema>;
export type CourseVersionOverview = Static<typeof courseVersionOverviewSchema>;
export type PublishCourseDraftBody = Static<typeof publishCourseDraftSchema>;
