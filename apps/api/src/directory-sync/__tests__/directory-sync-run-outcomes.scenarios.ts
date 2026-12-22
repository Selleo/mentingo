import {
  DIRECTORY_SYNC_CONNECTION_STATUSES,
  DIRECTORY_SYNC_RUN_STATUSES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";

export const ANNA = {
  externalId: "google-user-anna",
  email: "anna@workspace.test",
} as const;

export const BOB = {
  externalId: "google-user-bob",
  email: "bob@workspace.test",
} as const;

export const FORMER_ADMIN = {
  externalId: "google-user-former-admin",
  email: "former-admin@workspace.test",
} as const;

export const GOOGLE_GROUPS = {
  ADMINS: "google-group-admins",
  CREATORS: "google-group-creators",
  SALES: "google-group-sales",
  SUPPORT: "google-group-support",
} as const;

export const UNMAPPED_GROUP_NAME = "Book club";

export const RUN_CHANGES = {
  CREATE: "create",
  LINK: "link",
  ROLE_CHANGE: "role_change",
  ARCHIVE: "archive",
  RESTORE: "restore",
  SUSPENDED_WITHOUT_ACCOUNT: "suspended_without_account",
  ARCHIVED_BY_ADMIN: "archived_by_admin",
  GROUP_MEMBERSHIP: "group_membership",
} as const;

export type RunChange = (typeof RUN_CHANGES)[keyof typeof RUN_CHANGES];

const UNCHANGED_RUN_SUMMARY = {
  status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
  createdUsersCount: 0,
  linkedUsersCount: 0,
  roleChangedUsersCount: 0,
  archivedUsersCount: 0,
  restoredUsersCount: 0,
  groupMembershipChangedUsersCount: 0,
  skippedUsersCount: 0,
} as const;

export const RUN_SUMMARY_CASES = [
  {
    title: "counts an account created for a new directory user",
    change: RUN_CHANGES.CREATE,
    expectedSummary: { ...UNCHANGED_RUN_SUMMARY, createdUsersCount: 1 },
  },
  {
    title: "counts an existing account linked by email",
    change: RUN_CHANGES.LINK,
    expectedSummary: { ...UNCHANGED_RUN_SUMMARY, linkedUsersCount: 1 },
  },
  {
    title: "counts a role changed to follow a mapped group",
    change: RUN_CHANGES.ROLE_CHANGE,
    expectedSummary: { ...UNCHANGED_RUN_SUMMARY, roleChangedUsersCount: 1 },
  },
  {
    title: "counts an account archived because it is suspended in the directory",
    change: RUN_CHANGES.ARCHIVE,
    expectedSummary: { ...UNCHANGED_RUN_SUMMARY, archivedUsersCount: 1 },
  },
  {
    title: "counts an account restored once it is active in the directory again",
    change: RUN_CHANGES.RESTORE,
    expectedSummary: { ...UNCHANGED_RUN_SUMMARY, restoredUsersCount: 1 },
  },
  {
    title: "counts a suspended directory user without an account as skipped",
    change: RUN_CHANGES.SUSPENDED_WITHOUT_ACCOUNT,
    expectedSummary: { ...UNCHANGED_RUN_SUMMARY, skippedUsersCount: 1 },
  },
  {
    title: "counts an account archived by an admin as skipped",
    change: RUN_CHANGES.ARCHIVED_BY_ADMIN,
    expectedSummary: { ...UNCHANGED_RUN_SUMMARY, skippedUsersCount: 1 },
  },
  {
    title: "counts a user whose mapped groups changed",
    change: RUN_CHANGES.GROUP_MEMBERSHIP,
    expectedSummary: { ...UNCHANGED_RUN_SUMMARY, groupMembershipChangedUsersCount: 1 },
  },
] as const;

export const CONNECTION_STATES = {
  VERIFIED: "verified",
  FAILING_WITH_MISSING_GROUP: "failing_with_missing_group",
  UNVERIFIED: "unverified",
} as const;

export type ConnectionState = (typeof CONNECTION_STATES)[keyof typeof CONNECTION_STATES];

export const DIRECTORY_RESPONSES = {
  USERS: "users",
  ACCESS_DENIED: "access_denied",
  UNEXPECTED_ERROR: "unexpected_error",
} as const;

export type DirectoryResponse = (typeof DIRECTORY_RESPONSES)[keyof typeof DIRECTORY_RESPONSES];

export const CONNECTION_HEALTH_CASES = [
  {
    title: "makes a failing connection active again after a successful run",
    connectionState: CONNECTION_STATES.FAILING_WITH_MISSING_GROUP,
    directoryResponse: DIRECTORY_RESPONSES.USERS,
    expected: {
      runStatus: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
      connectionStatus: DIRECTORY_SYNC_CONNECTION_STATUSES.ACTIVE,
      missingExternalIds: [],
      hasSyncedSuccessfully: true,
      directoryWasRead: true,
    },
  },
  {
    title: "marks the connection failing when Google denies access during a run",
    connectionState: CONNECTION_STATES.VERIFIED,
    directoryResponse: DIRECTORY_RESPONSES.ACCESS_DENIED,
    expected: {
      runStatus: DIRECTORY_SYNC_RUN_STATUSES.FAILED,
      connectionStatus: DIRECTORY_SYNC_CONNECTION_STATUSES.FAILING,
      missingExternalIds: [],
      hasSyncedSuccessfully: false,
      directoryWasRead: true,
    },
  },
  {
    title: "keeps the connection active when a run fails for an unexpected reason",
    connectionState: CONNECTION_STATES.VERIFIED,
    directoryResponse: DIRECTORY_RESPONSES.UNEXPECTED_ERROR,
    expected: {
      runStatus: DIRECTORY_SYNC_RUN_STATUSES.FAILED,
      connectionStatus: DIRECTORY_SYNC_CONNECTION_STATUSES.ACTIVE,
      missingExternalIds: [],
      hasSyncedSuccessfully: false,
      directoryWasRead: true,
    },
  },
  {
    title: "fails a run of a connection that was never verified without reading the directory",
    connectionState: CONNECTION_STATES.UNVERIFIED,
    directoryResponse: DIRECTORY_RESPONSES.USERS,
    expected: {
      runStatus: DIRECTORY_SYNC_RUN_STATUSES.FAILED,
      connectionStatus: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
      missingExternalIds: [],
      hasSyncedSuccessfully: false,
      directoryWasRead: false,
    },
  },
] as const;

export const LAST_ADMIN_CHANGES = {
  SUSPEND: "suspend",
  DEMOTE: "demote",
  DEMOTE_WHILE_PROMOTING_ANOTHER: "demote_while_promoting_another",
} as const;

export type LastAdminChange = (typeof LAST_ADMIN_CHANGES)[keyof typeof LAST_ADMIN_CHANGES];

export const LAST_ADMIN_SAFEGUARD_CASES = [
  {
    title: "stops a run that would archive the last active admin",
    lastAdminChange: LAST_ADMIN_CHANGES.SUSPEND,
    expected: {
      runStatus: DIRECTORY_SYNC_RUN_STATUSES.ABORTED_BY_SAFEGUARD,
      formerAdmin: { archived: false, roleSlugs: [SYSTEM_ROLE_SLUGS.ADMIN] },
    },
  },
  {
    title: "stops a run that would demote the last active admin",
    lastAdminChange: LAST_ADMIN_CHANGES.DEMOTE,
    expected: {
      runStatus: DIRECTORY_SYNC_RUN_STATUSES.ABORTED_BY_SAFEGUARD,
      formerAdmin: { archived: false, roleSlugs: [SYSTEM_ROLE_SLUGS.ADMIN] },
    },
  },
  {
    title: "demotes the last admin when the same run creates another admin",
    lastAdminChange: LAST_ADMIN_CHANGES.DEMOTE_WHILE_PROMOTING_ANOTHER,
    expected: {
      runStatus: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
      formerAdmin: { archived: false, roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT] },
    },
  },
] as const;

export const CONNECTION_CREATOR_STATES = {
  ACTIVE_ADMIN: "active_admin",
  ARCHIVED_ADMIN: "archived_admin",
  WITHOUT_USER_MANAGEMENT: "without_user_management",
} as const;

export type ConnectionCreatorState =
  (typeof CONNECTION_CREATOR_STATES)[keyof typeof CONNECTION_CREATOR_STATES];

export const RUN_ACTORS = {
  CONNECTION_CREATOR: "connection_creator",
  OTHER_ADMIN: "other_admin",
  NOBODY: "nobody",
} as const;

export type RunActor = (typeof RUN_ACTORS)[keyof typeof RUN_ACTORS];

export const SCHEDULED_RUN_ACTOR_CASES = [
  {
    title: "records a scheduled run under the admin who set up the connection",
    creatorState: CONNECTION_CREATOR_STATES.ACTIVE_ADMIN,
    otherAdminExists: true,
    expected: {
      runStatus: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
      actor: RUN_ACTORS.CONNECTION_CREATOR,
    },
  },
  {
    title: "records a scheduled run under another admin once the connection's creator is archived",
    creatorState: CONNECTION_CREATOR_STATES.ARCHIVED_ADMIN,
    otherAdminExists: true,
    expected: { runStatus: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED, actor: RUN_ACTORS.OTHER_ADMIN },
  },
  {
    title: "fails a scheduled run when nobody left may manage users",
    creatorState: CONNECTION_CREATOR_STATES.WITHOUT_USER_MANAGEMENT,
    otherAdminExists: false,
    expected: { runStatus: DIRECTORY_SYNC_RUN_STATUSES.FAILED, actor: RUN_ACTORS.NOBODY },
  },
] as const;

export const WELCOME_EMAIL_CASES = [
  {
    title: "invites a created user to set a password when welcome emails are on",
    sendWelcomeEmail: true,
    expectedInvitedEmails: [ANNA.email],
  },
  {
    title: "does not invite a created user when welcome emails are off",
    sendWelcomeEmail: false,
    expectedInvitedEmails: [],
  },
] as const;
