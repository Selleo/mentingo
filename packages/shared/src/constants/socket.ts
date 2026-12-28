export const USER_SOCKET_EVENTS = {
  JOIN: "join:user",
  LEAVE: "leave:user",
} as const;

export type UserSocketEvent = (typeof USER_SOCKET_EVENTS)[keyof typeof USER_SOCKET_EVENTS];

export const LESSON_EDITING_SOCKET_EVENTS = {
  WATCH: "watch:lesson-editing",
  PRESENCE: "lesson-editing:presence",
  UPDATED: "lesson-editing:updated",
  VERSION_CHANGED: "lesson-editing:version",
} as const;
