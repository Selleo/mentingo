import { LIVE_TRAINING_RESOURCE_RELATIONSHIP_TYPES } from "@repo/shared";

export const MATERIAL_SECTIONS = {
  BEFORE: LIVE_TRAINING_RESOURCE_RELATIONSHIP_TYPES.BEFORE,
  AFTER: LIVE_TRAINING_RESOURCE_RELATIONSHIP_TYPES.AFTER,
} as const;

export const UPLOAD_SECTION_CASES = [
  { title: "before the training", section: MATERIAL_SECTIONS.BEFORE },
  { title: "after the training", section: MATERIAL_SECTIONS.AFTER },
] as const;

export const UPLOAD_REJECTIONS = {
  UNKNOWN_SECTION: "unknownSection",
  RUNNING_SESSION: "runningSession",
  UNRELATED_TRAINER: "unrelatedTrainer",
} as const;

export type UploadRejection = (typeof UPLOAD_REJECTIONS)[keyof typeof UPLOAD_REJECTIONS];

export const UNKNOWN_MATERIAL_SECTION = "live_training_during";

export const UPLOAD_REJECTION_CASES = [
  {
    title: "the section is neither before nor after the training",
    rejection: UPLOAD_REJECTIONS.UNKNOWN_SECTION,
    status: 400,
    message: "liveTraining.errors.invalidResourceRelationshipType",
  },
  {
    title: "a session of the training is running",
    rejection: UPLOAD_REJECTIONS.RUNNING_SESSION,
    status: 400,
    message: "liveTraining.errors.activeSessionUpdateForbidden",
  },
  {
    title: "the uploader is a trainer who does not host it",
    rejection: UPLOAD_REJECTIONS.UNRELATED_TRAINER,
    status: 404,
    message: "liveTraining.errors.notFound",
  },
] as const;

export const MATERIAL_READERS = {
  ORGANIZER: "organizer",
  ENROLLED_LEARNER: "enrolledLearner",
  UNENROLLED_LEARNER: "unenrolledLearner",
} as const;

export type MaterialReader = (typeof MATERIAL_READERS)[keyof typeof MATERIAL_READERS];

export const TRAINING_PROGRESS = {
  UPCOMING: "upcoming",
  ENDED: "ended",
} as const;

export const DOWNLOAD_OUTCOMES = {
  DOWNLOADS: "downloads",
  CANNOT_FIND: "cannot find",
} as const;

export const DOWNLOAD_ACCESS_CASES = [
  {
    reader: MATERIAL_READERS.ORGANIZER,
    outcome: DOWNLOAD_OUTCOMES.DOWNLOADS,
    section: MATERIAL_SECTIONS.AFTER,
    handout: "follow-up",
    progress: TRAINING_PROGRESS.UPCOMING,
  },
  {
    reader: MATERIAL_READERS.ENROLLED_LEARNER,
    outcome: DOWNLOAD_OUTCOMES.DOWNLOADS,
    section: MATERIAL_SECTIONS.BEFORE,
    handout: "preparation",
    progress: TRAINING_PROGRESS.UPCOMING,
  },
  {
    reader: MATERIAL_READERS.ENROLLED_LEARNER,
    outcome: DOWNLOAD_OUTCOMES.CANNOT_FIND,
    section: MATERIAL_SECTIONS.AFTER,
    handout: "follow-up",
    progress: TRAINING_PROGRESS.UPCOMING,
  },
  {
    reader: MATERIAL_READERS.ENROLLED_LEARNER,
    outcome: DOWNLOAD_OUTCOMES.DOWNLOADS,
    section: MATERIAL_SECTIONS.AFTER,
    handout: "follow-up",
    progress: TRAINING_PROGRESS.ENDED,
  },
  {
    reader: MATERIAL_READERS.UNENROLLED_LEARNER,
    outcome: DOWNLOAD_OUTCOMES.CANNOT_FIND,
    section: MATERIAL_SECTIONS.BEFORE,
    handout: "preparation",
    progress: TRAINING_PROGRESS.UPCOMING,
  },
] as const;

export const STORAGE_URL_PREFIX = "https://storage.example.test/";
