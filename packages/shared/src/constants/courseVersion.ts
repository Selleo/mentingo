export const COURSE_VERSION_STATUSES = {
  DRAFT: "draft",
  PUBLISHED: "published",
} as const;

export type CourseVersionStatus =
  (typeof COURSE_VERSION_STATUSES)[keyof typeof COURSE_VERSION_STATUSES];

/** How a draft differs from the current version: not at all, only in wording, or in structure. */
export const COURSE_VERSION_CHANGE_KINDS = {
  NONE: "none",
  WORDING: "wording",
  STRUCTURAL: "structural",
} as const;

export type CourseVersionChangeKind =
  (typeof COURSE_VERSION_CHANGE_KINDS)[keyof typeof COURSE_VERSION_CHANGE_KINDS];

/** How a lesson of a draft differs from the same lesson in the current version. */
export const LESSON_VERSION_CHANGE_STATUSES = {
  ADDED: "added",
  REMOVED: "removed",
  IDENTICAL: "identical",
  MOVED: "moved",
  WORDING: "wording",
  STRUCTURAL: "structural",
} as const;

export type LessonVersionChangeStatus =
  (typeof LESSON_VERSION_CHANGE_STATUSES)[keyof typeof LESSON_VERSION_CHANGE_STATUSES];
