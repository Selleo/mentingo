export const COURSE_VERSION_STATUSES = {
  DRAFT: "draft",
  PUBLISHED: "published",
} as const;

export type CourseVersionStatus =
  (typeof COURSE_VERSION_STATUSES)[keyof typeof COURSE_VERSION_STATUSES];
