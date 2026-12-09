import { COURSE_CHAT_SOCKET_EVENTS } from "@repo/shared";

export const COURSE_CHAT_ROOM_ACTIONS = {
  START_THREAD: "starts a thread",
  REPLY: "replies to a thread",
  REACT: "reacts to a thread",
  DELETE: "deletes a thread",
} as const;

export const COURSE_CHAT_ROOM_BROADCASTS = [
  {
    action: COURSE_CHAT_ROOM_ACTIONS.START_THREAD,
    event: COURSE_CHAT_SOCKET_EVENTS.MESSAGE_CREATED,
  },
  { action: COURSE_CHAT_ROOM_ACTIONS.REPLY, event: COURSE_CHAT_SOCKET_EVENTS.MESSAGE_CREATED },
  {
    action: COURSE_CHAT_ROOM_ACTIONS.REACT,
    event: COURSE_CHAT_SOCKET_EVENTS.MESSAGE_REACTIONS_UPDATED,
  },
  { action: COURSE_CHAT_ROOM_ACTIONS.DELETE, event: COURSE_CHAT_SOCKET_EVENTS.MESSAGE_DELETED },
] as const;

export const COURSE_CHAT_JOIN_REJECTION_CAUSES = {
  NOT_ENROLLED: "the learner is not enrolled in the course",
  DISCUSSIONS_DISABLED: "course discussions are switched off",
  COURSE_MISSING: "no course is named",
} as const;

export const COURSE_CHAT_JOIN_REJECTIONS = [
  {
    cause: COURSE_CHAT_JOIN_REJECTION_CAUSES.NOT_ENROLLED,
    expectedMessage: "courseChat.errors.notEnrolled",
  },
  {
    cause: COURSE_CHAT_JOIN_REJECTION_CAUSES.DISCUSSIONS_DISABLED,
    expectedMessage: "features.error.disabled",
  },
  {
    cause: COURSE_CHAT_JOIN_REJECTION_CAUSES.COURSE_MISSING,
    expectedMessage: "courseChat.errors.courseIdRequired",
  },
] as const;
