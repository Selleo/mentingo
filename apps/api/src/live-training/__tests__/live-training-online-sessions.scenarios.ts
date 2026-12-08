import { LIVE_TRAINING_PARTICIPANT_ROLES } from "@repo/shared";

export const SESSION_PARTICIPANTS = {
  ADMIN: "admin",
  HOST_TRAINER: "hostTrainer",
  LEARNER: "learner",
} as const;

export type SessionParticipant = (typeof SESSION_PARTICIPANTS)[keyof typeof SESSION_PARTICIPANTS];

const PRESENTER_SOURCES = ["camera", "microphone", "screen_share", "screen_share_audio"];

export const JOIN_ROLE_CASES = [
  {
    title: "an admin joins as an admin who can present",
    participant: SESSION_PARTICIPANTS.ADMIN,
    viewerPermissions: { microphoneEnabled: false, cameraEnabled: false },
    expectedRole: LIVE_TRAINING_PARTICIPANT_ROLES.ADMIN,
    expectedSources: PRESENTER_SOURCES,
  },
  {
    title: "a hosting trainer joins as a host who can present",
    participant: SESSION_PARTICIPANTS.HOST_TRAINER,
    viewerPermissions: { microphoneEnabled: false, cameraEnabled: false },
    expectedRole: LIVE_TRAINING_PARTICIPANT_ROLES.HOST,
    expectedSources: PRESENTER_SOURCES,
  },
  {
    title: "a learner joins as an observer who cannot publish",
    participant: SESSION_PARTICIPANTS.LEARNER,
    viewerPermissions: { microphoneEnabled: false, cameraEnabled: false },
    expectedRole: LIVE_TRAINING_PARTICIPANT_ROLES.OBSERVER,
    expectedSources: [],
  },
  {
    title: "a learner may use camera and microphone when the training allows viewers to",
    participant: SESSION_PARTICIPANTS.LEARNER,
    viewerPermissions: { microphoneEnabled: true, cameraEnabled: true },
    expectedRole: LIVE_TRAINING_PARTICIPANT_ROLES.OBSERVER,
    expectedSources: ["camera", "microphone"],
  },
] as const;

export const START_REJECTIONS = {
  LIVEKIT_UNCONFIGURED: "liveKitUnconfigured",
  PARALLEL_SESSION_LIMIT: "parallelSessionLimit",
  ALREADY_RUNNING: "alreadyRunning",
  LEARNER_STARTS: "learnerStarts",
} as const;

export type StartRejection = (typeof START_REJECTIONS)[keyof typeof START_REJECTIONS];

export const START_REJECTION_CASES = [
  {
    title: "LiveKit is no longer configured",
    rejection: START_REJECTIONS.LIVEKIT_UNCONFIGURED,
    status: 400,
    message: "liveTraining.errors.liveKitNotConfigured",
  },
  {
    title: "the tenant already runs its maximum of parallel sessions",
    rejection: START_REJECTIONS.PARALLEL_SESSION_LIMIT,
    status: 400,
    message: "liveTraining.errors.maxParallelSessionsReached",
  },
  {
    title: "a session of the training is already running",
    rejection: START_REJECTIONS.ALREADY_RUNNING,
    status: 400,
    message: "liveTraining.errors.onlyScheduledCanBeStarted",
  },
  {
    title: "a learner tries to start it",
    rejection: START_REJECTIONS.LEARNER_STARTS,
    status: 403,
    message: "auth.error.missingPermission",
  },
] as const;

export const JOIN_REJECTIONS = {
  ROOM_FULL: "roomFull",
  OFFLINE_TRAINING: "offlineTraining",
  NO_RUNNING_SESSION: "noRunningSession",
} as const;

export type JoinRejection = (typeof JOIN_REJECTIONS)[keyof typeof JOIN_REJECTIONS];

export const JOIN_REJECTION_CASES = [
  {
    title: "the LiveKit room already holds the maximum number of participants",
    rejection: JOIN_REJECTIONS.ROOM_FULL,
    status: 400,
    message: "liveTraining.errors.maxParticipantsReached",
  },
  {
    title: "the running session is held offline",
    rejection: JOIN_REJECTIONS.OFFLINE_TRAINING,
    status: 400,
    message: "liveTraining.errors.onlineSessionRequired",
  },
  {
    title: "no session is running",
    rejection: JOIN_REJECTIONS.NO_RUNNING_SESSION,
    status: 404,
    message: "liveTraining.errors.sessionNotFound",
  },
] as const;

export const SESSION_HISTORY_ACCESS_CASES = [
  { participant: SESSION_PARTICIPANTS.ADMIN, status: 200 },
  { participant: SESSION_PARTICIPANTS.HOST_TRAINER, status: 200 },
  { participant: SESSION_PARTICIPANTS.LEARNER, status: 404 },
] as const;

export const ROOM_MAX_PARTICIPANTS = 3;
