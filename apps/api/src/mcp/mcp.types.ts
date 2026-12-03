import type { ENTITY_TYPES, SCORM_IMPORT_ACTION, SupportedLanguages } from "@repo/shared";
import type { Request } from "express";
import type { UUIDType } from "src/common";

export const MCP_UPLOAD_GRANT_KIND = {
  PLATFORM_ASSET: "platformAsset",
  USER_AVATAR: "userAvatar",
  THUMBNAIL: "thumbnail",
  CERTIFICATE_SIGNATURE: "certificateSignature",
  COVER: "cover",
  AI_MENTOR_AVATAR: "aiMentorAvatar",
  GENERIC_FILE: "genericFile",
  QUIZ_QUESTION_IMAGE: "quizQuestionImage",
  VIDEO_TUS: "videoTus",
  SCORM_TUS: "scormTus",
} as const;

export type McpUploadTargetType =
  | typeof ENTITY_TYPES.COURSE
  | typeof ENTITY_TYPES.LESSON
  | typeof ENTITY_TYPES.ARTICLES
  | typeof ENTITY_TYPES.NEWS;

export type McpRevisionEntity =
  | typeof ENTITY_TYPES.CATEGORY
  | typeof ENTITY_TYPES.COURSE
  | typeof ENTITY_TYPES.CHAPTER
  | typeof ENTITY_TYPES.LESSON
  | typeof ENTITY_TYPES.NEWS
  | typeof ENTITY_TYPES.ARTICLES;

export type McpReadFeatureCapability = { enabled: boolean; canList: boolean; canRead: boolean };
export type McpNativeFeatureCapabilities = {
  articles: McpReadFeatureCapability;
  news: McpReadFeatureCapability;
  qa: McpReadFeatureCapability;
  developmentPaths: McpReadFeatureCapability;
};

export type McpActorAccount = { email: string };

export type McpCallContext = {
  tool: string;
  requestId: string;
  arguments: Record<string, unknown>;
};

export type McpIdempotencyRecord = {
  fingerprint: string;
  state: "pending" | "complete";
  result?: Record<string, unknown>;
};

export type McpResource = { tenantId: UUIDType; origin: string; url: string };

export type McpAccessGrant = {
  userId: UUIDType;
  tenantId: UUIDType;
  sessionVersion?: string;
  mfaVerified?: boolean;
  clientId: string;
  resource: string;
  scopes: string[];
  expiresAt: number;
};

export type McpToolActor = {
  grant: McpAccessGrant;
  email: string;
};

export type McpLessonUploadGrant = {
  targetType: typeof ENTITY_TYPES.LESSON;
  targetId: UUIDType;
  userId: UUIDType;
  tenantId: UUIDType;
  lessonId: UUIDType;
  language: SupportedLanguages;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

export type McpEditorialUploadGrant = {
  targetType: typeof ENTITY_TYPES.ARTICLES | typeof ENTITY_TYPES.NEWS;
  targetId: UUIDType;
  userId: UUIDType;
  tenantId: UUIDType;
  language: SupportedLanguages;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

export type McpEditorialCoverUploadGrant = McpEditorialUploadGrant & {
  kind: typeof MCP_UPLOAD_GRANT_KIND.COVER;
  translations: Array<{
    language: SupportedLanguages;
    title?: string;
    summary?: string;
    content?: string;
  }>;
};

export type McpCourseUploadGrant = {
  targetType: typeof ENTITY_TYPES.COURSE;
  targetId: UUIDType;
  kind: typeof MCP_UPLOAD_GRANT_KIND.THUMBNAIL | typeof MCP_UPLOAD_GRANT_KIND.CERTIFICATE_SIGNATURE;
  userId: UUIDType;
  tenantId: UUIDType;
  language: SupportedLanguages;
  filename: string;
  mimeType: string;
  size: number;
  thumbnailPositionY?: number;
  expiresAt: number;
};

export type McpLearningPathUploadGrant = {
  targetType: typeof ENTITY_TYPES.LEARNING_PATH;
  targetId: UUIDType;
  kind: typeof MCP_UPLOAD_GRANT_KIND.THUMBNAIL | typeof MCP_UPLOAD_GRANT_KIND.CERTIFICATE_SIGNATURE;
  userId: UUIDType;
  tenantId: UUIDType;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

export type McpAvatarUploadGrant = {
  targetType: typeof ENTITY_TYPES.LESSON;
  targetId: UUIDType;
  kind: typeof MCP_UPLOAD_GRANT_KIND.AI_MENTOR_AVATAR;
  userId: UUIDType;
  tenantId: UUIDType;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

export type McpGenericFileUploadGrant = {
  kind: typeof MCP_UPLOAD_GRANT_KIND.GENERIC_FILE;
  resource: typeof ENTITY_TYPES.COURSE | typeof ENTITY_TYPES.LESSON;
  userId: UUIDType;
  tenantId: UUIDType;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

/** Uploads an unattached quiz question image resource for a course the actor can edit. */
export type McpQuizQuestionImageUploadGrant = {
  kind: typeof MCP_UPLOAD_GRANT_KIND.QUIZ_QUESTION_IMAGE;
  targetType: typeof ENTITY_TYPES.COURSE;
  targetId: UUIDType;
  userId: UUIDType;
  tenantId: UUIDType;
  language: SupportedLanguages;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

export type McpVideoTusGrant = {
  kind: typeof MCP_UPLOAD_GRANT_KIND.VIDEO_TUS;
  targetType:
    | typeof ENTITY_TYPES.COURSE
    | typeof ENTITY_TYPES.LESSON
    | typeof ENTITY_TYPES.ARTICLES
    | typeof ENTITY_TYPES.NEWS;
  targetId: UUIDType;
  language: SupportedLanguages;
  uploadId: UUIDType;
  userId: UUIDType;
  tenantId: UUIDType;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

export type McpScormTusGrant = {
  kind: typeof MCP_UPLOAD_GRANT_KIND.SCORM_TUS;
  operation: McpScormUploadGrant["operation"];
  targetType: McpScormUploadGrant["targetType"];
  targetId: UUIDType;
  packageId: UUIDType;
  userId: UUIDType;
  tenantId: UUIDType;
  expiresAt: number;
};

export type McpScormUploadGrant = {
  operation:
    | typeof SCORM_IMPORT_ACTION.CREATE_COURSE
    | typeof SCORM_IMPORT_ACTION.CREATE_LESSON
    | typeof SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE;
  targetType: typeof ENTITY_TYPES.COURSE | typeof ENTITY_TYPES.CHAPTER | typeof ENTITY_TYPES.LESSON;
  targetId: UUIDType;
  userId: UUIDType;
  tenantId: UUIDType;
  language: SupportedLanguages;
  title: string;
  description?: string;
  categoryId?: UUIDType;
  filename: string;
  mimeType: string;
  size: number;
  thumbnailFilename?: string;
  thumbnailMimeType?: string;
  thumbnailSize?: number;
  expiresAt: number;
};

export type McpPlatformAssetUploadGrant = {
  kind: typeof MCP_UPLOAD_GRANT_KIND.PLATFORM_ASSET;
  targetType: typeof ENTITY_TYPES.GLOBAL_SETTINGS;
  targetId: UUIDType;
  asset:
    | "platformLogo"
    | "platformSimpleLogo"
    | "loginBackground"
    | "certificateBackground"
    | "loginDocument";
  name?: string;
  userId: UUIDType;
  tenantId: UUIDType;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

export type McpUserAvatarUploadGrant = {
  kind: typeof MCP_UPLOAD_GRANT_KIND.USER_AVATAR;
  targetType: typeof ENTITY_TYPES.USER;
  targetId: UUIDType;
  userId: UUIDType;
  tenantId: UUIDType;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

export type McpUploadGrant =
  | McpPlatformAssetUploadGrant
  | McpUserAvatarUploadGrant
  | McpLessonUploadGrant
  | McpEditorialUploadGrant
  | McpEditorialCoverUploadGrant
  | McpCourseUploadGrant
  | McpLearningPathUploadGrant
  | McpAvatarUploadGrant
  | McpGenericFileUploadGrant
  | McpQuizQuestionImageUploadGrant
  | McpVideoTusGrant
  | McpScormUploadGrant
  | McpScormTusGrant;

/** An upload grant as stored, bound to the session version and MFA assurance of its requester. */
export type McpStoredUploadGrant = McpUploadGrant & McpCredentialAssurance;

export type McpCredentialAssurance = { sessionVersion?: string; mfaVerified?: boolean };

export type McpCredentialOwner = McpCredentialAssurance & { userId: UUIDType; tenantId: UUIDType };

export type McpRequest = Request & {
  mcpUploadGrant?: McpUploadGrant;
  mcpUploadGrantToken?: string;
  mcpActor?: McpToolActor;
};
