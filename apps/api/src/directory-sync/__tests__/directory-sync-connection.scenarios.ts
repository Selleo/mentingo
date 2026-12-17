import {
  DIRECTORY_SYNC_CONNECTION_STATUSES,
  DIRECTORY_SYNC_ERROR_KEYS,
  DIRECTORY_SYNC_SCOPE_TYPES,
} from "@repo/shared";

export const ADMINISTRATOR_EMAIL = "it-admin@workspace.test";

export const SERVICE_ACCOUNT_KEY = {
  client_email: "directory-sync@project.iam.gserviceaccount.com",
  client_id: "1234567890",
  private_key: "-----BEGIN PRIVATE KEY-----\nkey\n-----END PRIVATE KEY-----\n",
} as const;

export const DIRECTORY_SYNC_ENDPOINTS = {
  SETUP_DETAILS: "setup details",
  CONNECTION: "the connection",
  CONNECTION_SETTINGS: "connection settings",
  VERIFICATION: "verification",
  ORGANIZATIONAL_UNITS: "organizational units",
  GROUP_SEARCH: "group search",
  ROLE_MAPPINGS: "role mappings",
  GROUP_MAPPINGS: "group mappings",
  MANUAL_SYNC: "a manual sync",
  RUN_HISTORY: "run history",
  DISCONNECT: "disconnecting",
} as const;

export type DirectorySyncEndpoint =
  (typeof DIRECTORY_SYNC_ENDPOINTS)[keyof typeof DIRECTORY_SYNC_ENDPOINTS];

export const ENDPOINT_WITHOUT_PERMISSION_CASES = [
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.SETUP_DETAILS },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.CONNECTION },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.CONNECTION_SETTINGS },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.VERIFICATION },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.ORGANIZATIONAL_UNITS },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.GROUP_SEARCH },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.ROLE_MAPPINGS },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.GROUP_MAPPINGS },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.MANUAL_SYNC },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.RUN_HISTORY },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.DISCONNECT },
] as const;

export const ENDPOINT_WITHOUT_CONNECTION_CASES = [
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.VERIFICATION },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.ORGANIZATIONAL_UNITS },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.GROUP_SEARCH },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.ROLE_MAPPINGS },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.GROUP_MAPPINGS },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.MANUAL_SYNC },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.RUN_HISTORY },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.DISCONNECT },
] as const;

export const SCOPE_SETTINGS_CASES = [
  {
    title: "drops scope IDs for the all-users scope",
    scopeType: DIRECTORY_SYNC_SCOPE_TYPES.ALL_USERS,
    scopeExternalIds: ["ou-sales"],
    expected: { status: 200, scopeExternalIds: [] },
  },
  {
    title: "stores each org unit in scope once",
    scopeType: DIRECTORY_SYNC_SCOPE_TYPES.ORGANIZATIONAL_UNITS,
    scopeExternalIds: ["ou-sales", "ou-sales", "ou-engineering"],
    expected: { status: 200, scopeExternalIds: ["ou-sales", "ou-engineering"] },
  },
  {
    title: "refuses a group scope without groups",
    scopeType: DIRECTORY_SYNC_SCOPE_TYPES.GROUPS,
    scopeExternalIds: [],
    expected: { status: 400, message: DIRECTORY_SYNC_ERROR_KEYS.INVALID_SCOPE },
  },
] as const;

export const ADMINISTRATOR_CHANGE_CASES = [
  {
    title: "keeps the verification when the administrator email only changes case",
    administratorEmail: ADMINISTRATOR_EMAIL.toUpperCase(),
    expected: {
      status: DIRECTORY_SYNC_CONNECTION_STATUSES.ACTIVE,
      isVerified: true,
      administratorEmail: ADMINISTRATOR_EMAIL,
    },
  },
  {
    title: "asks for a new verification when the administrator changes",
    administratorEmail: "new-admin@workspace.test",
    expected: {
      status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
      isVerified: false,
      administratorEmail: "new-admin@workspace.test",
    },
  },
] as const;

export const INVALID_CONNECTION_SETTINGS = {
  UNKNOWN_DEFAULT_ROLE: "unknown_default_role",
  ARCHIVE_LIMIT_BELOW_MINIMUM: "archive_limit_below_minimum",
  ARCHIVE_LIMIT_ABOVE_MAXIMUM: "archive_limit_above_maximum",
  MALFORMED_ADMINISTRATOR_EMAIL: "malformed_administrator_email",
} as const;

export type InvalidConnectionSetting =
  (typeof INVALID_CONNECTION_SETTINGS)[keyof typeof INVALID_CONNECTION_SETTINGS];

export const INVALID_CONNECTION_SETTINGS_CASES = [
  {
    title: "refuses a default role that does not exist",
    invalidSetting: INVALID_CONNECTION_SETTINGS.UNKNOWN_DEFAULT_ROLE,
    expectedMessage: DIRECTORY_SYNC_ERROR_KEYS.INVALID_ROLE,
  },
  {
    title: "refuses an archive limit below one percent",
    invalidSetting: INVALID_CONNECTION_SETTINGS.ARCHIVE_LIMIT_BELOW_MINIMUM,
    expectedMessage: null,
  },
  {
    title: "refuses an archive limit above one hundred percent",
    invalidSetting: INVALID_CONNECTION_SETTINGS.ARCHIVE_LIMIT_ABOVE_MAXIMUM,
    expectedMessage: null,
  },
  {
    title: "refuses an administrator email that is not an email",
    invalidSetting: INVALID_CONNECTION_SETTINGS.MALFORMED_ADMINISTRATOR_EMAIL,
    expectedMessage: null,
  },
] as const;

export const PROVIDER_FAILURES = {
  ACCESS_DENIED: "access_denied",
  NOT_CONFIGURED: "not_configured",
} as const;

export type ProviderFailure = (typeof PROVIDER_FAILURES)[keyof typeof PROVIDER_FAILURES];

export const VERIFICATION_FAILURE_CASES = [
  {
    title: "keeps a new connection pending when Google denies access",
    previouslyVerified: false,
    providerFailure: PROVIDER_FAILURES.ACCESS_DENIED,
    expected: {
      message: DIRECTORY_SYNC_ERROR_KEYS.DIRECTORY_ACCESS_DENIED,
      status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
    },
  },
  {
    title: "marks a verified connection as failing when Google denies access",
    previouslyVerified: true,
    providerFailure: PROVIDER_FAILURES.ACCESS_DENIED,
    expected: {
      message: DIRECTORY_SYNC_ERROR_KEYS.DIRECTORY_ACCESS_DENIED,
      status: DIRECTORY_SYNC_CONNECTION_STATUSES.FAILING,
    },
  },
  {
    title: "asks for the service account key when the tenant has not stored one",
    previouslyVerified: false,
    providerFailure: PROVIDER_FAILURES.NOT_CONFIGURED,
    expected: {
      message: DIRECTORY_SYNC_ERROR_KEYS.SERVICE_ACCOUNT_KEY_MISSING,
      status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
    },
  },
] as const;

export const DIRECTORY_PICKER_CASES = [
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.ORGANIZATIONAL_UNITS },
  { endpoint: DIRECTORY_SYNC_ENDPOINTS.GROUP_SEARCH },
] as const;

export const ORGANIZATIONAL_UNITS = [
  { externalId: "ou-sales", path: "/Sales", name: "Sales" },
  { externalId: "ou-engineering", path: "/Engineering", name: "Engineering" },
];

export const DIRECTORY_GROUPS = [
  { externalId: "google-group-sales", email: "sales@workspace.test", name: "Sales" },
];

export const GROUP_SEARCH_PHRASE = "sales";

export const INVALID_ROLE_MAPPINGS = {
  DUPLICATE_GROUP: "duplicate_group",
  DUPLICATE_PRIORITY: "duplicate_priority",
  UNKNOWN_ROLE: "unknown_role",
} as const;

export type InvalidRoleMappings =
  (typeof INVALID_ROLE_MAPPINGS)[keyof typeof INVALID_ROLE_MAPPINGS];

export const INVALID_ROLE_MAPPINGS_CASES = [
  {
    title: "refuses to map one directory group to two roles",
    invalidRoleMappings: INVALID_ROLE_MAPPINGS.DUPLICATE_GROUP,
    expectedMessage: DIRECTORY_SYNC_ERROR_KEYS.DUPLICATE_ROLE_MAPPING,
  },
  {
    title: "refuses two role mappings with the same priority",
    invalidRoleMappings: INVALID_ROLE_MAPPINGS.DUPLICATE_PRIORITY,
    expectedMessage: DIRECTORY_SYNC_ERROR_KEYS.DUPLICATE_ROLE_MAPPING,
  },
  {
    title: "refuses a role mapping to a role that does not exist",
    invalidRoleMappings: INVALID_ROLE_MAPPINGS.UNKNOWN_ROLE,
    expectedMessage: DIRECTORY_SYNC_ERROR_KEYS.INVALID_ROLE,
  },
] as const;

export const INVALID_GROUP_MAPPINGS = {
  DUPLICATE_DIRECTORY_GROUP: "duplicate_directory_group",
  DUPLICATE_MENTINGO_GROUP: "duplicate_mentingo_group",
  UNKNOWN_MENTINGO_GROUP: "unknown_mentingo_group",
} as const;

export type InvalidGroupMappings =
  (typeof INVALID_GROUP_MAPPINGS)[keyof typeof INVALID_GROUP_MAPPINGS];

export const INVALID_GROUP_MAPPINGS_CASES = [
  {
    title: "refuses to map one directory group twice",
    invalidGroupMappings: INVALID_GROUP_MAPPINGS.DUPLICATE_DIRECTORY_GROUP,
    expectedMessage: DIRECTORY_SYNC_ERROR_KEYS.DUPLICATE_GROUP_MAPPING,
  },
  {
    title: "refuses to map two directory groups to one Mentingo group",
    invalidGroupMappings: INVALID_GROUP_MAPPINGS.DUPLICATE_MENTINGO_GROUP,
    expectedMessage: DIRECTORY_SYNC_ERROR_KEYS.DUPLICATE_GROUP_MAPPING,
  },
  {
    title: "refuses a mapping to a Mentingo group that does not exist",
    invalidGroupMappings: INVALID_GROUP_MAPPINGS.UNKNOWN_MENTINGO_GROUP,
    expectedMessage: DIRECTORY_SYNC_ERROR_KEYS.INVALID_GROUP,
  },
] as const;

export const MAPPED_DIRECTORY_GROUPS = {
  SALES: {
    externalGroupId: "google-group-sales",
    externalGroupEmail: "sales@workspace.test",
    externalGroupName: "Sales team",
  },
  SUPPORT: {
    externalGroupId: "google-group-support",
    externalGroupEmail: "support@workspace.test",
    externalGroupName: "Support team",
  },
} as const;

export const EXISTING_GROUP_NAME = "Customer support";

export const RUN_HISTORY_CREATED_AT = [
  "2026-01-01T08:00:00.000Z",
  "2026-01-02T08:00:00.000Z",
  "2026-01-03T08:00:00.000Z",
] as const;

export const STALE_RUN_AGE_MILLISECONDS = 3 * 60 * 60 * 1000;

export const SYNCED_ACCOUNT = {
  email: "anna@workspace.test",
  externalId: "google-user-anna",
} as const;

export const UNSYNCED_ACCOUNT_LOCATIONS = {
  SAME_TENANT_WITHOUT_LINK: "same_tenant_without_link",
  OTHER_TENANT: "other_tenant",
} as const;

export type UnsyncedAccountLocation =
  (typeof UNSYNCED_ACCOUNT_LOCATIONS)[keyof typeof UNSYNCED_ACCOUNT_LOCATIONS];

export const ROLE_RESTORE_WITHOUT_SYNCED_USER_CASES = [
  {
    title: "refuses to restore directory roles of a user who is not synced",
    accountLocation: UNSYNCED_ACCOUNT_LOCATIONS.SAME_TENANT_WITHOUT_LINK,
  },
  {
    title: "does not restore directory roles of a synced user in another tenant",
    accountLocation: UNSYNCED_ACCOUNT_LOCATIONS.OTHER_TENANT,
  },
] as const;
