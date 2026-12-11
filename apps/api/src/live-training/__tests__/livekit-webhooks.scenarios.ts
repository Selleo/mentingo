export const LIVEKIT_WEBHOOK_EVENTS = {
  PARTICIPANT_JOINED: "participant_joined",
  PARTICIPANT_LEFT: "participant_left",
  PARTICIPANT_CONNECTION_ABORTED: "participant_connection_aborted",
  ROOM_FINISHED: "room_finished",
} as const;

export const UNEXPECTED_ROOM_FINISHED_REASON = "livekit_room_finished_unexpectedly";

export const WEBHOOK_SIGNATURES = {
  VALID: "valid",
  UNSIGNED: "unsigned",
  WRONG_SECRET: "wrongSecret",
  BODY_CHANGED_AFTER_SIGNING: "bodyChangedAfterSigning",
} as const;

export type WebhookSignature = (typeof WEBHOOK_SIGNATURES)[keyof typeof WEBHOOK_SIGNATURES];

export const OTHER_LIVEKIT_SECRET = "another-livekit-api-secret-with-32-plus-chars";

export const UNVERIFIED_WEBHOOK_CASES = [
  { title: "an unsigned event", signature: WEBHOOK_SIGNATURES.UNSIGNED },
  { title: "an event signed with another secret", signature: WEBHOOK_SIGNATURES.WRONG_SECRET },
  {
    title: "an event whose body changed after signing",
    signature: WEBHOOK_SIGNATURES.BODY_CHANGED_AFTER_SIGNING,
  },
] as const;

export const LEAVE_EVENT_CASES = [
  { event: LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_LEFT },
  { event: LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_CONNECTION_ABORTED },
] as const;

export const IGNORED_EVENT_KINDS = {
  UNKNOWN_ROOM: "unknownRoom",
  FOREIGN_IDENTITY: "foreignIdentity",
  OTHER_TENANT_ROOM: "otherTenantRoom",
} as const;

export type IgnoredEventKind = (typeof IGNORED_EVENT_KINDS)[keyof typeof IGNORED_EVENT_KINDS];

export const IGNORED_EVENT_CASES = [
  { title: "a join in a room no session uses", kind: IGNORED_EVENT_KINDS.UNKNOWN_ROOM },
  {
    title: "a join by a participant LiveKit did not admit through Mentingo",
    kind: IGNORED_EVENT_KINDS.FOREIGN_IDENTITY,
  },
  {
    title: "a join in a room that belongs to another tenant",
    kind: IGNORED_EVENT_KINDS.OTHER_TENANT_ROOM,
  },
] as const;

export const FOREIGN_PARTICIPANT_IDENTITY = "guest-without-mentingo-account";

/** Seconds after the session clock starts at which a learner joins and leaves the room. */
export const RECONNECTING_LEARNER_TIMELINE = {
  firstJoin: 0,
  firstLeave: 60,
  rejoin: 120,
  secondLeave: 210,
  attendedSeconds: 150,
} as const;

export const SECONDS_IN_ROOM_BEFORE_IT_FINISHED = 300;
