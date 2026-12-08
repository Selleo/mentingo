import { VIDEO_UPLOAD_STATUS } from "@repo/shared";

import { BUNNY_WEBHOOK_VIDEO_STATUSES } from "src/file/video-metadata.constants";

export const BUNNY_WEBHOOK_SIGNATURE_HEADERS = {
  "x-bunnystream-signature": "a".repeat(64),
  "x-bunnystream-signature-version": "v1",
  "x-bunnystream-signature-algorithm": "hmac-sha256",
};

export const BUNNY_TUS_ENDPOINT = "https://video.example.test/tusupload";
export const BUNNY_PLAYBACK_URL = "https://video.example.test/playlist.m3u8";
export const STORED_IMAGE_ETAG = '"stored-image-etag"';
export const UNKNOWN_BINARY_CONTENT = Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05]);

export const GENERIC_UPLOAD_REJECTION_KINDS = {
  EMPTY_FILE: "emptyFile",
  UNKNOWN_CONTENT: "unknownContent",
  MISMATCHED_CONTENT_TYPE: "mismatchedContentType",
  VIDEO_FILE: "videoFile",
} as const;

export type GenericUploadRejectionKind =
  (typeof GENERIC_UPLOAD_REJECTION_KINDS)[keyof typeof GENERIC_UPLOAD_REJECTION_KINDS];

export const GENERIC_UPLOAD_REJECTIONS = [
  {
    case: "an empty file",
    kind: GENERIC_UPLOAD_REJECTION_KINDS.EMPTY_FILE,
    expectedMessage: "files.toast.invalidData",
  },
  {
    case: "content of no recognised type",
    kind: GENERIC_UPLOAD_REJECTION_KINDS.UNKNOWN_CONTENT,
    expectedMessage: "files.toast.invalidFileType",
  },
  {
    case: "a PDF declared as an image",
    kind: GENERIC_UPLOAD_REJECTION_KINDS.MISMATCHED_CONTENT_TYPE,
    expectedMessage: "files.toast.contentTypeMismatch",
  },
  {
    case: "a video, which must go through TUS",
    kind: GENERIC_UPLOAD_REJECTION_KINDS.VIDEO_FILE,
    expectedMessage: "Video uploads must use the TUS endpoints",
  },
] as const;

export const VIDEO_UPLOAD_TARGETS = {
  OTHER_AUTHORS_COURSE_AS_ADMIN: "another author's course as an admin",
  OWN_COURSE_AS_AUTHOR: "their own course as its author",
  OTHER_AUTHORS_COURSE_AS_CONTENT_CREATOR: "another author's course as a content creator",
  EXPORTED_COURSE_AS_AUTHOR: "an exported copy of their course as its author",
  COURSE_AS_STUDENT: "a course as a student",
  UNKNOWN_COURSE: "a course that does not exist",
  OTHER_TENANT_COURSE: "a course of another tenant",
  OWN_NEWS_AS_AUTHOR: "their own news as its author",
  OTHER_AUTHORS_NEWS_AS_CONTENT_CREATOR: "another author's news as a content creator",
  OTHER_AUTHORS_ARTICLE_AS_ADMIN: "another author's article as an admin",
  OTHER_AUTHORS_ARTICLE_AS_CONTENT_CREATOR: "another author's article as a content creator",
  UNKNOWN_ARTICLE: "an article that does not exist",
} as const;

export type VideoUploadTarget = (typeof VIDEO_UPLOAD_TARGETS)[keyof typeof VIDEO_UPLOAD_TARGETS];

export const VIDEO_UPLOAD_AUTHORIZATION_CASES = [
  {
    target: VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_COURSE_AS_ADMIN,
    expectedStatus: 201,
    expectedMessage: null,
  },
  {
    target: VIDEO_UPLOAD_TARGETS.OWN_COURSE_AS_AUTHOR,
    expectedStatus: 201,
    expectedMessage: null,
  },
  {
    target: VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_COURSE_AS_CONTENT_CREATOR,
    expectedStatus: 403,
    expectedMessage: "adminCourseView.errors.forbidden.updateCourse",
  },
  {
    target: VIDEO_UPLOAD_TARGETS.EXPORTED_COURSE_AS_AUTHOR,
    expectedStatus: 403,
    expectedMessage: "masterCourse.error.exportedCourseReadonly",
  },
  {
    target: VIDEO_UPLOAD_TARGETS.COURSE_AS_STUDENT,
    expectedStatus: 403,
    expectedMessage: "auth.error.missingPermission",
  },
  {
    target: VIDEO_UPLOAD_TARGETS.UNKNOWN_COURSE,
    expectedStatus: 404,
    expectedMessage: "adminCourseView.errors.notFound.course",
  },
  {
    target: VIDEO_UPLOAD_TARGETS.OTHER_TENANT_COURSE,
    expectedStatus: 404,
    expectedMessage: "adminCourseView.errors.notFound.course",
  },
  {
    target: VIDEO_UPLOAD_TARGETS.OWN_NEWS_AS_AUTHOR,
    expectedStatus: 201,
    expectedMessage: null,
  },
  {
    target: VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_NEWS_AS_CONTENT_CREATOR,
    expectedStatus: 403,
    expectedMessage: "files.toast.uploadForbidden",
  },
  {
    target: VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_ARTICLE_AS_ADMIN,
    expectedStatus: 201,
    expectedMessage: null,
  },
  {
    target: VIDEO_UPLOAD_TARGETS.OTHER_AUTHORS_ARTICLE_AS_CONTENT_CREATOR,
    expectedStatus: 403,
    expectedMessage: "files.toast.uploadForbidden",
  },
  {
    target: VIDEO_UPLOAD_TARGETS.UNKNOWN_ARTICLE,
    expectedStatus: 404,
    expectedMessage: "files.toast.uploadTargetNotFound",
  },
] as const;

export const VIDEO_INIT_REJECTION_KINDS = {
  NON_VIDEO_MIME_TYPE: "nonVideoMimeType",
  OVERSIZED_VIDEO: "oversizedVideo",
  OVERSIZED_COURSE_TRAILER: "oversizedCourseTrailer",
  MISSING_TARGET: "missingTarget",
} as const;

export type VideoInitRejectionKind =
  (typeof VIDEO_INIT_REJECTION_KINDS)[keyof typeof VIDEO_INIT_REJECTION_KINDS];

export const VIDEO_INIT_REJECTIONS = [
  {
    case: "the file is not a video",
    kind: VIDEO_INIT_REJECTION_KINDS.NON_VIDEO_MIME_TYPE,
    expectedMessage: "Invalid video mime type",
  },
  {
    case: "the video exceeds the size limit",
    kind: VIDEO_INIT_REJECTION_KINDS.OVERSIZED_VIDEO,
    expectedMessage: "uploadFile.toast.videoTooLarge",
  },
  {
    case: "a course trailer exceeds the trailer size limit",
    kind: VIDEO_INIT_REJECTION_KINDS.OVERSIZED_COURSE_TRAILER,
    expectedMessage: "uploadFile.toast.videoTooLarge",
  },
  {
    case: "it names neither an entity nor a context",
    kind: VIDEO_INIT_REJECTION_KINDS.MISSING_TARGET,
    expectedMessage: "Missing entityId or contextId",
  },
] as const;

export const TUS_REJECTION_KINDS = {
  STALE_OFFSET: "staleOffset",
  NON_VIDEO_CHUNK: "nonVideoChunk",
  OTHER_UPLOADER: "otherUploader",
  UNDERSIZED_INTERMEDIATE_CHUNK: "undersizedIntermediateChunk",
  CHUNK_BEYOND_DECLARED_LENGTH: "chunkBeyondDeclaredLength",
} as const;

export type TusRejectionKind = (typeof TUS_REJECTION_KINDS)[keyof typeof TUS_REJECTION_KINDS];

export const TUS_REJECTIONS = [
  {
    case: "a chunk sent at a stale offset",
    kind: TUS_REJECTION_KINDS.STALE_OFFSET,
    expectedStatus: 409,
  },
  {
    case: "a first chunk that is not a video",
    kind: TUS_REJECTION_KINDS.NON_VIDEO_CHUNK,
    expectedStatus: 400,
  },
  {
    case: "a chunk from a user who did not start the upload",
    kind: TUS_REJECTION_KINDS.OTHER_UPLOADER,
    expectedStatus: 403,
  },
  {
    case: "a non-final chunk below the multipart part size",
    kind: TUS_REJECTION_KINDS.UNDERSIZED_INTERMEDIATE_CHUNK,
    expectedStatus: 400,
  },
  {
    case: "a chunk running past the declared upload length",
    kind: TUS_REJECTION_KINDS.CHUNK_BEYOND_DECLARED_LENGTH,
    expectedStatus: 400,
  },
] as const;

export const MULTIPART_PART_SIZE_BYTES = 5 * 1024 * 1024;
export const FINAL_CHUNK_SIZE_BYTES = 1024;

export const BUNNY_UPLOAD_WEBHOOK_CASES = [
  {
    webhook: "finished",
    bunnyStatus: BUNNY_WEBHOOK_VIDEO_STATUSES.FINISHED,
    expectedUploadStatus: VIDEO_UPLOAD_STATUS.PROCESSED,
  },
  {
    webhook: "resolution finished",
    bunnyStatus: BUNNY_WEBHOOK_VIDEO_STATUSES.RESOLUTION_FINISHED,
    expectedUploadStatus: VIDEO_UPLOAD_STATUS.PROCESSED,
  },
  {
    webhook: "encoding",
    bunnyStatus: BUNNY_WEBHOOK_VIDEO_STATUSES.ENCODING,
    expectedUploadStatus: VIDEO_UPLOAD_STATUS.QUEUED,
  },
] as const;

export const BUNNY_WEBHOOK_REJECTION_KINDS = {
  MISSING_SIGNATURE: "missingSignature",
  INVALID_SIGNATURE: "invalidSignature",
  MISSING_VIDEO_ID: "missingVideoId",
} as const;

export type BunnyWebhookRejectionKind =
  (typeof BUNNY_WEBHOOK_REJECTION_KINDS)[keyof typeof BUNNY_WEBHOOK_REJECTION_KINDS];

export const BUNNY_WEBHOOK_REJECTIONS = [
  {
    case: "it carries no signature",
    kind: BUNNY_WEBHOOK_REJECTION_KINDS.MISSING_SIGNATURE,
    expectedMessage: "Invalid Bunny webhook signature",
  },
  {
    case: "its signature does not match",
    kind: BUNNY_WEBHOOK_REJECTION_KINDS.INVALID_SIGNATURE,
    expectedMessage: "Invalid Bunny webhook signature",
  },
  {
    case: "it names no video",
    kind: BUNNY_WEBHOOK_REJECTION_KINDS.MISSING_VIDEO_ID,
    expectedMessage: "Missing video identifier",
  },
] as const;

export const THUMBNAIL_VIEWERS = {
  ANONYMOUS_VISITOR: "an anonymous visitor",
  ANONYMOUS_VISITOR_OF_FREEMIUM_CHAPTER: "an anonymous visitor of a freemium chapter",
  UNENROLLED_STUDENT: "a student not enrolled in the course",
  ENROLLED_STUDENT: "an enrolled student",
  COURSE_AUTHOR: "the course author",
  ADMIN: "an admin",
} as const;

export type ThumbnailViewer = (typeof THUMBNAIL_VIEWERS)[keyof typeof THUMBNAIL_VIEWERS];

export const LESSON_THUMBNAIL_ACCESS_CASES = [
  { viewer: THUMBNAIL_VIEWERS.ANONYMOUS_VISITOR, expectedStatus: 403 },
  { viewer: THUMBNAIL_VIEWERS.ANONYMOUS_VISITOR_OF_FREEMIUM_CHAPTER, expectedStatus: 200 },
  { viewer: THUMBNAIL_VIEWERS.UNENROLLED_STUDENT, expectedStatus: 403 },
  { viewer: THUMBNAIL_VIEWERS.ENROLLED_STUDENT, expectedStatus: 200 },
  { viewer: THUMBNAIL_VIEWERS.COURSE_AUTHOR, expectedStatus: 200 },
  { viewer: THUMBNAIL_VIEWERS.ADMIN, expectedStatus: 200 },
] as const;

export const BUNNY_THUMBNAIL_URL = "https://video.example.test/thumbnail.jpg";
export const YOUTUBE_VIDEO_ID = "dQw4w9WgXcQ";
export const UNSUPPORTED_VIDEO_URL = "https://videos.example.test/watch/123";
