export const PREPARED_TEXT_CONTENT =
  "Course authoring material: operators lock out the conveyor before clearing a jam.";

export const PREPARATION_KINDS = {
  COURSE_MATERIAL: "course material",
  MENTOR_CONTEXT: "AI mentor context",
} as const;

export type PreparationKind = (typeof PREPARATION_KINDS)[keyof typeof PREPARATION_KINDS];

export const PREPARATION_CASES = [
  {
    kind: PREPARATION_KINDS.COURSE_MATERIAL,
    expectedMetadata: { courseAuthoringStaging: true },
  },
  {
    kind: PREPARATION_KINDS.MENTOR_CONTEXT,
    expectedMetadata: { courseAuthoringStaging: true, courseAuthoringMentorContext: true },
  },
] as const;

export const PREPARATION_FAILURES = {
  NO_EXTRACTABLE_TEXT: "a file without extractable text",
  INCOMPLETE_EMBEDDINGS: "fewer embeddings than chunks",
} as const;

export type PreparationFailure = (typeof PREPARATION_FAILURES)[keyof typeof PREPARATION_FAILURES];

export const PREPARATION_FAILURE_CASES = [
  {
    failure: PREPARATION_FAILURES.NO_EXTRACTABLE_TEXT,
    expectedError: "ingestion.error.noExtractableText",
  },
  {
    failure: PREPARATION_FAILURES.INCOMPLETE_EMBEDDINGS,
    expectedError: "ingestion.error.incompleteEmbeddings",
  },
] as const;

export const KEPT_STAGING_DOCUMENTS = {
  RECENT_UNASSIGNED: "recent staging material no lesson uses yet",
  EXPIRED_ASSIGNED: "expired staging material a lesson uses",
  EXPIRED_MANUAL_UPLOAD: "an expired document uploaded outside course authoring",
} as const;

export type KeptStagingDocument =
  (typeof KEPT_STAGING_DOCUMENTS)[keyof typeof KEPT_STAGING_DOCUMENTS];

export const KEPT_STAGING_DOCUMENT_CASES = [
  { document: KEPT_STAGING_DOCUMENTS.RECENT_UNASSIGNED },
  { document: KEPT_STAGING_DOCUMENTS.EXPIRED_ASSIGNED },
  { document: KEPT_STAGING_DOCUMENTS.EXPIRED_MANUAL_UPLOAD },
] as const;

export const STAGING_CLEANUP_CUTOFF = "2026-06-01T00:00:00.000Z";
export const BEFORE_STAGING_CLEANUP_CUTOFF = "2026-05-01T00:00:00.000Z";
export const AFTER_STAGING_CLEANUP_CUTOFF = "2026-06-15T00:00:00.000Z";
