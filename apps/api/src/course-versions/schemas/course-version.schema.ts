import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";
import {
  COURSE_VERSION_CHANGE_KINDS,
  LESSON_VERSION_CHANGE_STATUSES,
} from "src/course-versions/comparison/course-version-comparison.constants";

import type { Static } from "@sinclair/typebox";

export const courseVersionNumberSchema = Type.Object({
  id: UUIDSchema,
  major: Type.Integer(),
  minor: Type.Integer(),
  publishedAt: Type.String(),
});

export const courseVersionOverviewSchema = Type.Object({
  courseId: UUIDSchema,
  currentVersion: courseVersionNumberSchema,
  draft: Type.Union([Type.Object({ id: UUIDSchema, createdAt: Type.String() }), Type.Null()]),
  learnersStarted: Type.Boolean(),
  draftRequired: Type.Boolean(),
});

export const startedCourseDraftSchema = Type.Composite([
  courseVersionOverviewSchema,
  Type.Object({
    /**
     * Each copied row's ID in the published version paired with its ID in the draft, so editors
     * can carry unsaved changes over. For a draft that already existed, only rows it has not
     * changed beyond their wording are paired.
     */
    copiedIds: Type.Array(Type.Object({ publishedId: UUIDSchema, draftId: UUIDSchema })),
  }),
]);

export type CourseVersionNumber = Static<typeof courseVersionNumberSchema>;
export type CourseVersionOverview = Static<typeof courseVersionOverviewSchema>;
export type StartedCourseDraft = Static<typeof startedCourseDraftSchema>;

export const lessonVersionChangeSchema = Type.Object({
  lineageId: UUIDSchema,
  publishedLessonId: Type.Union([UUIDSchema, Type.Null()]),
  draftLessonId: Type.Union([UUIDSchema, Type.Null()]),
  title: Type.Union([Type.String(), Type.Null()]),
  status: Type.Union([
    Type.Literal(LESSON_VERSION_CHANGE_STATUSES.ADDED),
    Type.Literal(LESSON_VERSION_CHANGE_STATUSES.REMOVED),
    Type.Literal(LESSON_VERSION_CHANGE_STATUSES.IDENTICAL),
    Type.Literal(LESSON_VERSION_CHANGE_STATUSES.MOVED),
    Type.Literal(LESSON_VERSION_CHANGE_STATUSES.WORDING),
    Type.Literal(LESSON_VERSION_CHANGE_STATUSES.STRUCTURAL),
  ]),
  redoRequiredOnSwitch: Type.Boolean(),
});

export const courseDraftChangesSchema = Type.Object({
  kind: Type.Union([
    Type.Literal(COURSE_VERSION_CHANGE_KINDS.NONE),
    Type.Literal(COURSE_VERSION_CHANGE_KINDS.WORDING),
    Type.Literal(COURSE_VERSION_CHANGE_KINDS.STRUCTURAL),
  ]),
  chaptersChanged: Type.Boolean(),
  wordingChangeCount: Type.Integer(),
  lessons: Type.Array(lessonVersionChangeSchema),
});

export type LessonVersionChangeResponse = Static<typeof lessonVersionChangeSchema>;
export type CourseDraftChanges = Static<typeof courseDraftChangesSchema>;

export const learnerCourseVersionSchema = Type.Object({
  id: UUIDSchema,
  major: Type.Integer(),
  minor: Type.Integer(),
});

export const learnerCourseVersionStatusSchema = Type.Object({
  courseId: UUIDSchema,
  newestVersion: learnerCourseVersionSchema,
  learnerVersion: Type.Union([learnerCourseVersionSchema, Type.Null()]),
  completedLearnerVersion: Type.Boolean(),
  newerVersionAvailable: Type.Boolean(),
  lessonsToRedoCount: Type.Integer(),
});

export type LearnerCourseVersion = Static<typeof learnerCourseVersionSchema>;
export type LearnerCourseVersionStatus = Static<typeof learnerCourseVersionStatusSchema>;

export const forceCourseVersionSwitchSchema = Type.Object({
  studentIds: Type.Optional(Type.Array(UUIDSchema, { minItems: 1, maxItems: 1000 })),
});

export const forcedCourseVersionSwitchSchema = Type.Object({
  courseVersionId: UUIDSchema,
  queuedLearnerCount: Type.Integer(),
});

export type ForceCourseVersionSwitchBody = Static<typeof forceCourseVersionSwitchSchema>;
export type ForcedCourseVersionSwitch = Static<typeof forcedCourseVersionSwitchSchema>;

const nullableString = Type.Union([Type.String(), Type.Null()]);

export const courseVersionRevisionSummarySchema = Type.Object({
  minor: Type.Integer(),
  publishedAt: Type.String(),
  publishedByName: nullableString,
});

export const courseVersionHistoryEntrySchema = Type.Object({
  id: UUIDSchema,
  major: Type.Integer(),
  minor: Type.Integer(),
  publishedAt: Type.String(),
  publishedByName: nullableString,
  isCurrent: Type.Boolean(),
  learnerCount: Type.Integer(),
  revisions: Type.Array(courseVersionRevisionSummarySchema),
});

export const courseVersionHistorySchema = Type.Object({
  versions: Type.Array(courseVersionHistoryEntrySchema),
});

export type CourseVersionHistoryEntry = Static<typeof courseVersionHistoryEntrySchema>;
export type CourseVersionHistory = Static<typeof courseVersionHistorySchema>;
