import type {
  VERSION_WORDING_FIELDS,
  WORDING_UPDATE_KINDS,
} from "./course-version-comparison.constants";
import type {
  COURSE_VERSION_CHANGE_KINDS,
  LESSON_VERSION_CHANGE_STATUSES,
  LocalizedText,
} from "@repo/shared";
import type { UUIDType } from "src/common";

export type CourseVersionChangeKind =
  (typeof COURSE_VERSION_CHANGE_KINDS)[keyof typeof COURSE_VERSION_CHANGE_KINDS];

export type LessonVersionChangeStatus =
  (typeof LESSON_VERSION_CHANGE_STATUSES)[keyof typeof LESSON_VERSION_CHANGE_STATUSES];

export type VersionWordingSource = keyof typeof VERSION_WORDING_FIELDS;

export type VersionWordingField = {
  [Source in VersionWordingSource]: {
    source: Source;
    field: keyof (typeof VERSION_WORDING_FIELDS)[Source] & string;
  };
}[VersionWordingSource];

export type VersionWordingValue = LocalizedText | string | null;

/** One wording field whose text differs between the current version and the draft. */
export type CourseVersionWordingChange = VersionWordingField & {
  lessonLineageId: UUIDType | null;
  publishedRowId: UUIDType;
  before: VersionWordingValue;
  after: VersionWordingValue;
};

export type LessonVersionChange = {
  lineageId: UUIDType;
  publishedLessonId: UUIDType | null;
  draftLessonId: UUIDType | null;
  title: LocalizedText | null;
  status: LessonVersionChangeStatus;
};

export type CourseVersionComparison = {
  kind: CourseVersionChangeKind;
  chaptersChanged: boolean;
  lessons: LessonVersionChange[];
  wordingChanges: CourseVersionWordingChange[];
};

type VersionWordingTarget = { source: VersionWordingSource; rowId: UUIDType; column: string };

/**
 * A wording change as written to its column: plain text replaces the value; a localized value
 * changes only the translations that differ, where null removes a translation.
 */
export type VersionWordingUpdate =
  | (VersionWordingTarget & { kind: typeof WORDING_UPDATE_KINDS.TEXT; text: string | null })
  | (VersionWordingTarget & {
      kind: typeof WORDING_UPDATE_KINDS.TRANSLATIONS;
      changedTranslations: Record<string, string | null>;
    });
