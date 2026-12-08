export const CREATE_REJECTIONS = {
  END_NOT_AFTER_START: "endNotAfterStart",
  UNKNOWN_HOST: "unknownHost",
  HOST_WITHOUT_TRAINER_ROLE: "hostWithoutTrainerRole",
  UNKNOWN_COURSE: "unknownCourse",
  UNKNOWN_RESOURCE: "unknownResource",
  ONLINE_WITHOUT_LIVEKIT: "onlineWithoutLiveKit",
  LEARNER_SCHEDULES: "learnerSchedules",
} as const;

export type CreateRejection = (typeof CREATE_REJECTIONS)[keyof typeof CREATE_REJECTIONS];

export const CREATE_REJECTION_CASES = [
  {
    title: "it does not end after it starts",
    rejection: CREATE_REJECTIONS.END_NOT_AFTER_START,
    status: 400,
    message: "liveTraining.errors.invalidSchedule",
  },
  {
    title: "a host does not exist",
    rejection: CREATE_REJECTIONS.UNKNOWN_HOST,
    status: 400,
    message: "liveTraining.errors.invalidTrainer",
  },
  {
    title: "a host is not a trainer",
    rejection: CREATE_REJECTIONS.HOST_WITHOUT_TRAINER_ROLE,
    status: 400,
    message: "liveTraining.errors.hostMustHaveTrainerRole",
  },
  {
    title: "a linked course does not exist",
    rejection: CREATE_REJECTIONS.UNKNOWN_COURSE,
    status: 400,
    message: "liveTraining.errors.invalidCourse",
  },
  {
    title: "a material does not exist",
    rejection: CREATE_REJECTIONS.UNKNOWN_RESOURCE,
    status: 400,
    message: "liveTraining.errors.invalidResource",
  },
  {
    title: "it is online while LiveKit is not configured",
    rejection: CREATE_REJECTIONS.ONLINE_WITHOUT_LIVEKIT,
    status: 400,
    message: "liveTraining.errors.liveKitNotConfigured",
  },
  {
    title: "a learner schedules it",
    rejection: CREATE_REJECTIONS.LEARNER_SCHEDULES,
    status: 403,
    message: "auth.error.missingPermission",
  },
] as const;

export const MANAGERS = {
  ADMIN: "admin",
  ORGANIZING_TRAINER: "organizingTrainer",
  ASSIGNED_HOST: "assignedHost",
  UNRELATED_TRAINER: "unrelatedTrainer",
} as const;

export type Manager = (typeof MANAGERS)[keyof typeof MANAGERS];

export const EDIT_ACCESS_CASES = [
  { manager: MANAGERS.ADMIN, status: 200 },
  { manager: MANAGERS.ORGANIZING_TRAINER, status: 200 },
  { manager: MANAGERS.ASSIGNED_HOST, status: 200 },
  { manager: MANAGERS.UNRELATED_TRAINER, status: 404 },
] as const;

export const DELETE_ACCESS_CASES = [
  { manager: MANAGERS.ADMIN, status: 204, cancelled: true },
  { manager: MANAGERS.ORGANIZING_TRAINER, status: 204, cancelled: true },
  { manager: MANAGERS.ASSIGNED_HOST, status: 403, cancelled: false },
  { manager: MANAGERS.UNRELATED_TRAINER, status: 403, cancelled: false },
] as const;

export const DELETE_BLOCKERS = {
  LIVE_LESSON: "liveLesson",
  RUNNING_SESSION: "runningSession",
} as const;

export type DeleteBlocker = (typeof DELETE_BLOCKERS)[keyof typeof DELETE_BLOCKERS];

export const DELETE_BLOCKER_CASES = [
  {
    title: "a course lesson still holds it",
    blocker: DELETE_BLOCKERS.LIVE_LESSON,
    message: "liveTraining.errors.deleteAssignedToLesson",
  },
  {
    title: "a session of it is running",
    blocker: DELETE_BLOCKERS.RUNNING_SESSION,
    message: "liveTraining.errors.activeSessionUpdateForbidden",
  },
] as const;

export const REMINDER_OFFSET_MINUTES = 15;

export const HOST_CANDIDATE_KEYWORD = "zelda";

export const MATCHING_TRAINER_FIRST_NAME = "Zelda";
