import { COURSE_STATUSES, LESSON_TYPES } from "@repo/shared";

import { LESSON_MEDIA_NODE_TYPES } from "../../../test/helpers/lesson-media-progress";

export const MEDIA_DURATION_SECONDS = 100;

export const PLAYED_RANGES: [number, number][] = [[0, 5]];

export const MEDIA_CARRY_OVER_CASES = [
  { nodeType: LESSON_MEDIA_NODE_TYPES.VIDEO, resourceContentType: "video/mp4" },
  { nodeType: LESSON_MEDIA_NODE_TYPES.AUDIO, resourceContentType: "audio/mpeg" },
];

export const UPGRADE_PATHS = {
  TO_VERSION_WITH_COPY: "to_version_with_copy",
  PAST_VERSION_WITH_COPY: "past_version_with_copy",
} as const;

export const COPIED_MEDIA_CARRY_OVER_CASES = MEDIA_CARRY_OVER_CASES.flatMap((mediaCase) => [
  {
    ...mediaCase,
    title: "switching to a version with its own copy of the file",
    upgradePath: UPGRADE_PATHS.TO_VERSION_WITH_COPY,
  },
  {
    ...mediaCase,
    title: "skipping over a version with its own copy of the file",
    upgradePath: UPGRADE_PATHS.PAST_VERSION_WITH_COPY,
  },
]);

export const CONTENT_AND_EMBED_LESSONS = [[LESSON_TYPES.CONTENT, LESSON_TYPES.EMBED]];

export const EMBED_URL = "https://example.com/embed";

export const VIDEO_CONTENT_TYPE = "video/mp4";

export const ORIGINAL_CAPTION = "Original caption";

export const CORRECTED_CAPTION = "Corrected caption";

export const NOT_ENROLLED_ACCESS_CASES = [
  {
    title: "opens a file of a freemium chapter to a learner who is not enrolled",
    isFreemium: true,
    publicPreviewEnabled: false,
    expectedStatus: 200,
  },
  {
    title: "opens a file of a publicly previewed course to a learner who is not enrolled",
    isFreemium: false,
    publicPreviewEnabled: true,
    expectedStatus: 200,
  },
  {
    title: "refuses a file to a learner who is not enrolled",
    isFreemium: false,
    publicPreviewEnabled: false,
    expectedStatus: 403,
  },
];

export const PREVIEWABLE_COURSE = { status: COURSE_STATUSES.PUBLISHED, priceInCents: 0 };

export const STORED_FILE = {
  body: Buffer.from("file"),
  contentType: "application/octet-stream",
  etag: "file-etag",
};
