import {
  COURSE_VERSION_CHANGE_KINDS,
  LESSON_VERSION_CHANGE_STATUSES,
  LESSON_TYPES,
} from "@repo/shared";

export const DRAFT_EDITS = {
  NONE: "none",
  REWORD_LESSON: "reword_lesson",
  ADD_LESSON: "add_lesson",
} as const;

export const CONTENT_WRITE_STATES = {
  NO_LEARNER_STARTED: "no_learner_started",
  LEARNER_STARTED: "learner_started",
  DRAFT_EXISTS: "draft_exists",
} as const;

export const LEARNER_SWITCH_STATES = {
  NOT_ENROLLED: "not_enrolled",
  NOT_STARTED: "not_started",
  ON_NEWEST_VERSION: "on_newest_version",
} as const;

export const VERSION_MANAGEMENT_ACTIONS = {
  READ_OVERVIEW: "read_overview",
  START_DRAFT: "start_draft",
  READ_DRAFT_CHANGES: "read_draft_changes",
  PUBLISH_DRAFT: "publish_draft",
  PUBLISH_DRAFT_WORDING: "publish_draft_wording",
  DISCARD_DRAFT: "discard_draft",
  FORCE_SWITCH: "force_switch",
} as const;

export const THREE_CONTENT_LESSONS = [
  [LESSON_TYPES.CONTENT, LESSON_TYPES.CONTENT, LESSON_TYPES.CONTENT],
];

export const QUIZ_AND_CONTENT_LESSONS = [[LESSON_TYPES.QUIZ, LESSON_TYPES.CONTENT]];

export const LEGACY_QUIZ_BLANK_COUNT = 3;

export const REWORDED_LESSON_TITLE = "Reworded lesson title";

export const REWORDED_OPTION_LABEL = "Reworded option label";

export const ONE_OF_THREE_LESSONS_PROGRESS = 33.33;

export const CONTENT_WRITE_GUARD_CASES = [
  {
    title: "edits the current version in place while no learner has started it",
    state: CONTENT_WRITE_STATES.NO_LEARNER_STARTED,
    expectedStatus: 200,
    expectedMessage: undefined,
  },
  {
    title: "requires a draft once a learner has started the current version",
    state: CONTENT_WRITE_STATES.LEARNER_STARTED,
    expectedStatus: 409,
    expectedMessage: "courseVersion.errors.draftRequired",
  },
  {
    title: "sends edits of the published version to the draft while one exists",
    state: CONTENT_WRITE_STATES.DRAFT_EXISTS,
    expectedStatus: 409,
    expectedMessage: "courseVersion.errors.editDraftInstead",
  },
] as const;

export const DRAFT_CHANGE_CASES = [
  {
    edit: DRAFT_EDITS.NONE,
    expectedKind: COURSE_VERSION_CHANGE_KINDS.NONE,
    expectedEditedLessonStatus: LESSON_VERSION_CHANGE_STATUSES.IDENTICAL,
    expectedRedoRequired: false,
  },
  {
    edit: DRAFT_EDITS.REWORD_LESSON,
    expectedKind: COURSE_VERSION_CHANGE_KINDS.WORDING,
    expectedEditedLessonStatus: LESSON_VERSION_CHANGE_STATUSES.WORDING,
    expectedRedoRequired: true,
  },
  {
    edit: DRAFT_EDITS.ADD_LESSON,
    expectedKind: COURSE_VERSION_CHANGE_KINDS.STRUCTURAL,
    expectedEditedLessonStatus: LESSON_VERSION_CHANGE_STATUSES.ADDED,
    expectedRedoRequired: true,
  },
] as const;

export const WORDING_PUBLISH_REFUSAL_CASES = [
  {
    edit: DRAFT_EDITS.NONE,
    expectedMessage: "courseVersion.errors.noChanges",
  },
  {
    edit: DRAFT_EDITS.ADD_LESSON,
    expectedMessage: "courseVersion.errors.structuralChanges",
  },
] as const;

export const LEARNER_SWITCH_REFUSAL_CASES = [
  {
    state: LEARNER_SWITCH_STATES.NOT_ENROLLED,
    expectedStatus: 403,
    expectedMessage: "courseVersion.errors.notEnrolled",
  },
  {
    state: LEARNER_SWITCH_STATES.NOT_STARTED,
    expectedStatus: 400,
    expectedMessage: "courseVersion.errors.notStarted",
  },
  {
    state: LEARNER_SWITCH_STATES.ON_NEWEST_VERSION,
    expectedStatus: 409,
    expectedMessage: "courseVersion.errors.alreadyOnNewestVersion",
  },
] as const;

export const VERSION_MANAGEMENT_ACCESS_CASES = Object.values(VERSION_MANAGEMENT_ACTIONS).map(
  (action) => ({ action }),
);

export const COURSE_VERSION_SWITCHED_EVENT_TYPE = "CourseVersionSwitchedEvent";
