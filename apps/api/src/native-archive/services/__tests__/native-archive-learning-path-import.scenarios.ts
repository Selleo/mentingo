export const IMPORT_STEPS = {
  COURSE_FILES_COPIED: "course_files_copied",
  TRANSACTION_OPENED: "transaction_opened",
  COURSE_CONTENT_WRITTEN: "course_content_written",
} as const;

export const FIRST_COURSE_HANDOUT = {
  sourceReference: "source-tenant/lesson/first-handout.pdf",
  contentType: "application/pdf",
  content: "Handout of the first course",
} as const;

export const SECOND_COURSE_HANDOUT = {
  sourceReference: "source-tenant/lesson/second-handout.pdf",
  contentType: "application/pdf",
  content: "Handout of the second course",
} as const;
