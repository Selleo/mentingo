import { ANNOUNCEMENT_AUDIENCES, SYSTEM_ROLE_SLUGS } from "@repo/shared";

export const ANNOUNCEMENT_TARGETS = {
  EVERYONE: "everyone",
  GROUP: "group",
  EMPTY_GROUP: "empty group",
} as const;

export const AUDIENCE_MEMBERS = {
  GROUP_MEMBER: "group member",
  OUTSIDER: "outsider",
} as const;

export const ANNOUNCEMENT_AUDIENCE_SCENARIOS = [
  {
    target: ANNOUNCEMENT_TARGETS.EVERYONE,
    recipients: "every active user except the author",
    expectedAudience: ANNOUNCEMENT_AUDIENCES.ALL_USERS,
    expectedRecipients: [AUDIENCE_MEMBERS.GROUP_MEMBER, AUDIENCE_MEMBERS.OUTSIDER],
  },
  {
    target: ANNOUNCEMENT_TARGETS.GROUP,
    recipients: "only the active members of the group",
    expectedAudience: ANNOUNCEMENT_AUDIENCES.SELECTED_USERS,
    expectedRecipients: [AUDIENCE_MEMBERS.GROUP_MEMBER],
  },
  {
    target: ANNOUNCEMENT_TARGETS.EMPTY_GROUP,
    recipients: "nobody",
    expectedAudience: ANNOUNCEMENT_AUDIENCES.SELECTED_USERS,
    expectedRecipients: [],
  },
] as const;

export const CROSS_TENANT_ACTIONS = {
  DELETE: "delete",
  MARK_AS_READ: "mark as read",
} as const;

export const CROSS_TENANT_ACTION_SCENARIOS = [
  { action: CROSS_TENANT_ACTIONS.DELETE, actorRole: SYSTEM_ROLE_SLUGS.ADMIN },
  { action: CROSS_TENANT_ACTIONS.MARK_AS_READ, actorRole: SYSTEM_ROLE_SLUGS.STUDENT },
] as const;
