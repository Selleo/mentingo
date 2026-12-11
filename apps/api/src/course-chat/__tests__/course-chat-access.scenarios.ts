import { SYSTEM_ROLE_SLUGS } from "@repo/shared";

const MISSING_PERMISSION = "auth.error.missingPermission";

export const COURSE_CHAT_ROLE_ACCESS = [
  {
    roleSlug: SYSTEM_ROLE_SLUGS.STUDENT,
    startThreadStatus: 201,
    startThreadMessage: undefined,
    moderationStatus: 403,
    moderationMessage: "courseChat.errors.cannotDeleteMessage",
  },
  {
    roleSlug: SYSTEM_ROLE_SLUGS.CONTENT_CREATOR,
    startThreadStatus: 201,
    startThreadMessage: undefined,
    moderationStatus: 403,
    moderationMessage: "courseChat.errors.cannotDeleteMessage",
  },
  {
    roleSlug: SYSTEM_ROLE_SLUGS.ADMIN,
    startThreadStatus: 201,
    startThreadMessage: undefined,
    moderationStatus: 200,
    moderationMessage: undefined,
  },
  {
    roleSlug: SYSTEM_ROLE_SLUGS.TRAINER,
    startThreadStatus: 403,
    startThreadMessage: MISSING_PERMISSION,
    moderationStatus: 403,
    moderationMessage: MISSING_PERMISSION,
  },
  {
    roleSlug: SYSTEM_ROLE_SLUGS.REVIEWER,
    startThreadStatus: 403,
    startThreadMessage: MISSING_PERMISSION,
    moderationStatus: 403,
    moderationMessage: MISSING_PERMISSION,
  },
] as const;

export const CROSS_TENANT_ACTIONS = {
  READ_THREADS: "read the course threads",
  READ_MEMBERS: "list the course members",
  READ_REPLIES: "read a thread's replies",
  REPLY: "reply to a thread",
  REACT: "react to a thread",
  DELETE: "delete a thread",
  FOLLOW: "follow a thread",
} as const;

export const CROSS_TENANT_REQUESTS = [
  {
    action: CROSS_TENANT_ACTIONS.READ_THREADS,
    expectedStatus: 403,
    expectedMessage: "courseChat.errors.notEnrolled",
  },
  {
    action: CROSS_TENANT_ACTIONS.READ_MEMBERS,
    expectedStatus: 403,
    expectedMessage: "courseChat.errors.notEnrolled",
  },
  {
    action: CROSS_TENANT_ACTIONS.READ_REPLIES,
    expectedStatus: 404,
    expectedMessage: "courseChat.errors.messageNotFound",
  },
  {
    action: CROSS_TENANT_ACTIONS.REPLY,
    expectedStatus: 400,
    expectedMessage: "courseChat.errors.invalidParentMessage",
  },
  {
    action: CROSS_TENANT_ACTIONS.REACT,
    expectedStatus: 404,
    expectedMessage: "courseChat.errors.messageNotFound",
  },
  {
    action: CROSS_TENANT_ACTIONS.DELETE,
    expectedStatus: 404,
    expectedMessage: "courseChat.errors.messageNotFound",
  },
  {
    action: CROSS_TENANT_ACTIONS.FOLLOW,
    expectedStatus: 404,
    expectedMessage: "courseChat.errors.messageNotFound",
  },
] as const;
