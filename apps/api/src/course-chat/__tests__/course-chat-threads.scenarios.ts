export const AROUND_MESSAGE_THREAD_COUNT = 5;
export const AROUND_MESSAGE_PER_PAGE = 2;
export const AROUND_MESSAGE_REQUESTED_PAGE = 2;

export const AROUND_MESSAGE_TARGETS = {
  THREAD: "thread",
  REPLY: "reply",
  UNKNOWN: "unknown",
} as const;

/** Thread indexes count from the oldest thread (0) to the newest (4). */
export const AROUND_MESSAGE_PAGES = [
  {
    description: "the newest thread",
    target: AROUND_MESSAGE_TARGETS.THREAD,
    threadIndex: 4,
    expectedPage: 1,
    expectedThreadIndexes: [3, 4],
  },
  {
    description: "a thread in the middle",
    target: AROUND_MESSAGE_TARGETS.THREAD,
    threadIndex: 2,
    expectedPage: 2,
    expectedThreadIndexes: [1, 2],
  },
  {
    description: "the oldest thread",
    target: AROUND_MESSAGE_TARGETS.THREAD,
    threadIndex: 0,
    expectedPage: 3,
    expectedThreadIndexes: [0],
  },
  {
    description: "a reply, which is not listed among threads",
    target: AROUND_MESSAGE_TARGETS.REPLY,
    threadIndex: 0,
    expectedPage: 1,
    expectedThreadIndexes: [3, 4],
  },
  {
    description: "an unknown message",
    target: AROUND_MESSAGE_TARGETS.UNKNOWN,
    threadIndex: 0,
    expectedPage: 1,
    expectedThreadIndexes: [3, 4],
  },
] as const;

export const THREAD_ACTIONS = {
  READ_REPLIES: "read its replies",
  REPLY: "reply to it",
  REACT: "react to it",
  DELETE: "delete it",
  FOLLOW: "follow it",
  UNFOLLOW: "unfollow it",
} as const;

export const ARCHIVED_THREAD_REQUESTS = [
  {
    action: THREAD_ACTIONS.READ_REPLIES,
    expectedStatus: 404,
    expectedMessage: "courseChat.errors.messageNotFound",
  },
  {
    action: THREAD_ACTIONS.REPLY,
    expectedStatus: 400,
    expectedMessage: "courseChat.errors.invalidParentMessage",
  },
  {
    action: THREAD_ACTIONS.REACT,
    expectedStatus: 404,
    expectedMessage: "courseChat.errors.messageNotFound",
  },
  {
    action: THREAD_ACTIONS.DELETE,
    expectedStatus: 404,
    expectedMessage: "courseChat.errors.messageNotFound",
  },
  {
    action: THREAD_ACTIONS.FOLLOW,
    expectedStatus: 404,
    expectedMessage: "courseChat.errors.messageNotFound",
  },
  {
    action: THREAD_ACTIONS.UNFOLLOW,
    expectedStatus: 404,
    expectedMessage: "courseChat.errors.messageNotFound",
  },
] as const;

export const UNAVAILABLE_FOLLOW_TARGETS = {
  DELETED_THREAD: "a deleted thread",
  MISSING_MESSAGE: "a message that does not exist",
} as const;

export const UNAVAILABLE_FOLLOW_REQUESTS = [
  { action: THREAD_ACTIONS.FOLLOW, target: UNAVAILABLE_FOLLOW_TARGETS.DELETED_THREAD },
  { action: THREAD_ACTIONS.UNFOLLOW, target: UNAVAILABLE_FOLLOW_TARGETS.DELETED_THREAD },
  { action: THREAD_ACTIONS.FOLLOW, target: UNAVAILABLE_FOLLOW_TARGETS.MISSING_MESSAGE },
  { action: THREAD_ACTIONS.UNFOLLOW, target: UNAVAILABLE_FOLLOW_TARGETS.MISSING_MESSAGE },
] as const;
