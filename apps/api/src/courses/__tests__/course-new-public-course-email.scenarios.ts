import { COURSE_STATUSES } from "@repo/shared";

export const NEW_PUBLIC_COURSE_SUBJECT_PREFIX = "New course available - ";

export const STATUS_CHANGES_WITHOUT_EMAIL = [
  { from: COURSE_STATUSES.DRAFT, to: COURSE_STATUSES.PRIVATE },
  { from: COURSE_STATUSES.PRIVATE, to: COURSE_STATUSES.DRAFT },
] as const;
