import {
  assessmentQuestionBlanks,
  assessmentQuestionChoiceOptions,
  assessmentQuestionDragAndDropOptions,
  assessmentQuestionMatchingPairs,
  assessmentQuestionOpenTextSettings,
  assessmentQuestionScaleOptions,
  assessmentQuestionTrueFalseStatements,
} from "src/storage/schema";

export const INITIAL_COURSE_VERSION_NUMBER = {
  MAJOR: 1,
  MINOR: 0,
} as const;

/** Who a course's content is read for; each audience sees a different version of the course. */
export const COURSE_VERSION_AUDIENCES = {
  LEARNER: "learner",
  PUBLISHED: "published",
  AUTHORING: "authoring",
  EXACT: "exact",
} as const;

/** Why content of a course version cannot be written; each is a translated error key. */
export const COURSE_CONTENT_WRITE_BLOCKERS = {
  EDIT_DRAFT_INSTEAD: "courseVersion.errors.editDraftInstead",
  VERSION_FROZEN: "courseVersion.errors.versionFrozen",
  DRAFT_REQUIRED: "courseVersion.errors.draftRequired",
} as const;

/** Switch errors besides conflicts and refused access meaning the learner no longer needs a forced switch. */
export const LEARNER_NO_LONGER_SWITCHABLE_ERRORS = [
  "courseVersion.errors.notEnrolled",
  "courseVersion.errors.alreadyOnNewestVersion",
  "courseVersion.errors.notStarted",
  "courseVersion.errors.courseNotFound",
  "courseVersion.errors.notFound",
  "adminUserView.error.userNotFound",
] as const;

export const COURSE_VERSION_SWITCH_JOB_NAME = "switch-learners-to-newest-course-version";

/**
 * How long the number of lessons a learner would redo on switching is reused. The newest version
 * can still change in place while nobody has started it, so the number may lag by this much.
 */
export const LESSONS_TO_REDO_CACHE_TTL_MS = 60_000;

/** Rows that belong to a quiz question and carry its wording. */
export const QUESTION_PART_TABLES = [
  assessmentQuestionChoiceOptions,
  assessmentQuestionTrueFalseStatements,
  assessmentQuestionMatchingPairs,
  assessmentQuestionScaleOptions,
  assessmentQuestionOpenTextSettings,
  assessmentQuestionBlanks,
  assessmentQuestionDragAndDropOptions,
] as const;
