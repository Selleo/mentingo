import {
  ENTITY_TYPES,
  FEATURE_SETTINGS_KEYS,
  PERMISSIONS,
  SYSTEM_ROLE_PERMISSIONS,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";

import { MCP_SCOPES } from "./mcp-tool-scope";

export const CONNECTION_KINDS = {
  OAUTH: "oauth",
  NATIVE_ASSISTANT: "nativeAssistant",
} as const;

const ALL_PERMISSIONS = Object.values(PERMISSIONS);
const STUDENT_PERMISSIONS = SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.STUDENT];
const CONTENT_CREATOR_PERMISSIONS = SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.CONTENT_CREATOR];

const ENABLED_FEATURES = {
  ...Object.fromEntries(Object.values(FEATURE_SETTINGS_KEYS).map((key) => [key, true])),
  learningPathsEnabled: true,
};
const DISABLED_FEATURES = {
  ...Object.fromEntries(Object.values(FEATURE_SETTINGS_KEYS).map((key) => [key, false])),
  learningPathsEnabled: false,
};

export const CONNECTION_PROFILES = [
  {
    profileName: "legacyAuthoringAdmin",
    connection: CONNECTION_KINDS.OAUTH,
    scopes: [MCP_SCOPES.AUTHORING],
    permissions: ALL_PERMISSIONS,
    settings: ENABLED_FEATURES,
  },
  {
    profileName: "accountAdmin",
    connection: CONNECTION_KINDS.OAUTH,
    scopes: [MCP_SCOPES.ACCOUNT_ACCESS],
    permissions: ALL_PERMISSIONS,
    settings: ENABLED_FEATURES,
  },
  {
    profileName: "accountAdminWithFeaturesDisabled",
    connection: CONNECTION_KINDS.OAUTH,
    scopes: [MCP_SCOPES.ACCOUNT_ACCESS],
    permissions: ALL_PERMISSIONS,
    settings: DISABLED_FEATURES,
  },
  {
    profileName: "accountContentCreator",
    connection: CONNECTION_KINDS.OAUTH,
    scopes: [MCP_SCOPES.ACCOUNT_ACCESS],
    permissions: CONTENT_CREATOR_PERMISSIONS,
    settings: ENABLED_FEATURES,
  },
  {
    profileName: "accountStudent",
    connection: CONNECTION_KINDS.OAUTH,
    scopes: [MCP_SCOPES.ACCOUNT_ACCESS],
    permissions: STUDENT_PERMISSIONS,
    settings: ENABLED_FEATURES,
  },
  {
    profileName: "studentRead",
    connection: CONNECTION_KINDS.OAUTH,
    scopes: [MCP_SCOPES.STUDENT_READ],
    permissions: STUDENT_PERMISSIONS,
    settings: ENABLED_FEATURES,
  },
  {
    profileName: "legacySearch",
    connection: CONNECTION_KINDS.OAUTH,
    scopes: [MCP_SCOPES.SEARCH],
    permissions: ALL_PERMISSIONS,
    settings: ENABLED_FEATURES,
  },
  {
    profileName: "nativeAdmin",
    connection: CONNECTION_KINDS.NATIVE_ASSISTANT,
    scopes: [],
    permissions: ALL_PERMISSIONS,
    settings: ENABLED_FEATURES,
  },
] as const;

export type ConnectionProfile = (typeof CONNECTION_PROFILES)[number];
export type ConnectionProfileName = ConnectionProfile["profileName"];

export const MANAGEMENT_PROFILE_NAME = "accountAdmin" satisfies ConnectionProfileName;

export const HANDLER_PROFILE_NAMES = [
  MANAGEMENT_PROFILE_NAME,
  "studentRead",
] as const satisfies readonly ConnectionProfileName[];

export const UPLOAD_TOOLS_WITH_TARGET_PERMISSIONS = [
  "request_authoring_upload",
  "request_editorial_cover_upload",
  "init_video_upload",
] as const;

export const UPLOAD_TARGET_TYPES = [
  ENTITY_TYPES.COURSE,
  ENTITY_TYPES.LESSON,
  ENTITY_TYPES.ARTICLES,
  ENTITY_TYPES.NEWS,
] as const;
