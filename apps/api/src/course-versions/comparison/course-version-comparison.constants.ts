export const COURSE_VERSION_CHANGE_KINDS = {
  NONE: "none",
  WORDING: "wording",
  STRUCTURAL: "structural",
} as const;

export const LESSON_VERSION_CHANGE_STATUSES = {
  ADDED: "added",
  REMOVED: "removed",
  IDENTICAL: "identical",
  MOVED: "moved",
  WORDING: "wording",
  STRUCTURAL: "structural",
} as const;

/** How a wording field is stored: a localized JSON object, or plain text in one language's row. */
export const WORDING_VALUE_KINDS = {
  LOCALIZED: "localized",
  SINGLE_LANGUAGE_TEXT: "single-language-text",
  TEXT: "text",
} as const;

/** How a wording change is written: whole plain text, or only the translations that changed. */
export const WORDING_UPDATE_KINDS = {
  TEXT: "text",
  TRANSLATIONS: "translations",
} as const;

/**
 * Content rows that can change wording without a new version, and their wording fields. Every
 * other field, row and table of a version counts as structural: a change there needs a new version.
 */
export const VERSION_WORDING_FIELDS = {
  chapters: { title: { column: "title", kind: WORDING_VALUE_KINDS.LOCALIZED } },
  lessons: {
    title: { column: "title", kind: WORDING_VALUE_KINDS.LOCALIZED },
    description: { column: "description", kind: WORDING_VALUE_KINDS.LOCALIZED },
  },
  questions: {
    prompt: { column: "prompt", kind: WORDING_VALUE_KINDS.LOCALIZED },
    title: { column: "title", kind: WORDING_VALUE_KINDS.LOCALIZED },
    description: { column: "description", kind: WORDING_VALUE_KINDS.LOCALIZED },
    correctFeedback: { column: "correctFeedback", kind: WORDING_VALUE_KINDS.LOCALIZED },
    incorrectFeedback: { column: "incorrectFeedback", kind: WORDING_VALUE_KINDS.LOCALIZED },
  },
  options: {
    optionText: { column: "label", kind: WORDING_VALUE_KINDS.SINGLE_LANGUAGE_TEXT },
    feedback: { column: "feedback", kind: WORDING_VALUE_KINDS.TEXT },
  },
  assessmentQuestionTrueFalseStatements: {
    statement: { column: "statement", kind: WORDING_VALUE_KINDS.TEXT },
  },
  assessmentQuestionScaleOptions: {
    label: { column: "label", kind: WORDING_VALUE_KINDS.LOCALIZED },
  },
  assessmentQuestionDragAndDropOptions: {
    label: { column: "label", kind: WORDING_VALUE_KINDS.TEXT },
  },
  assessmentQuestionMatchingPairs: {
    prompt: { column: "prompt", kind: WORDING_VALUE_KINDS.TEXT },
    match: { column: "match", kind: WORDING_VALUE_KINDS.TEXT },
  },
  assessmentFeedbackRanges: {
    message: { column: "message", kind: WORDING_VALUE_KINDS.LOCALIZED },
  },
} as const;

/** Lesson-owned snapshot rows, reached from a lesson through their references. */
export const LESSON_CONTENT_SNAPSHOT_KEYS = [
  "assessments",
  "assessmentFeedbackRanges",
  "questions",
  "options",
  "assessmentQuestionBlanks",
  "assessmentQuestionBlankAnswerSets",
  "assessmentQuestionDragAndDropOptions",
  "assessmentQuestionMatchingPairs",
  "assessmentQuestionScaleOptions",
  "assessmentQuestionTrueFalseStatements",
  "assessmentQuestionOpenTextSettings",
  "aiMentors",
  "aiMentorConfigurations",
  "aiMentorTeacherConfigurations",
  "aiMentorRoleplayConfigurations",
  "aiJudgeConfigurations",
  "aiJudgeCriteria",
  "aiJudgeScoreGuidance",
  "aiJudgeBlockingErrors",
  "aiMentorDocumentLinks",
  "scormPackages",
  "scormScos",
] as const;

/** Row fields that differ between versions without meaning a change: identities and bookkeeping. */
export const VERSION_IDENTITY_FIELDS = new Set([
  "id",
  "createdAt",
  "updatedAt",
  "tenantId",
  "lineageId",
  "courseVersionId",
  "durationEstimates",
  "authorId",
  "uploadedBy",
  "checksum",
  "lessonCount",
]);

/**
 * Attributes the editors write into rich text that are not content: Luma's block identities and
 * the video state the reader adds (errors, indexes, processing). Ignored when comparing text.
 */
export const DERIVED_MARKUP_ATTRIBUTES = [
  "data-authoring-block-id",
  "data-block-index",
  "data-error",
  "data-index",
  "data-processing-status",
] as const;
