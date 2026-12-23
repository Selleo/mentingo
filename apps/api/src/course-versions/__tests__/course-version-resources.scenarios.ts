import { LESSON_MEDIA_NODE_TYPES } from "../../../test/helpers/lesson-media-progress";

export const MEDIA_DURATION_SECONDS = 100;

export const PLAYED_RANGES: [number, number][] = [[0, 5]];

export const MEDIA_CARRY_OVER_CASES = [
  { nodeType: LESSON_MEDIA_NODE_TYPES.VIDEO, resourceContentType: "video/mp4" },
  { nodeType: LESSON_MEDIA_NODE_TYPES.AUDIO, resourceContentType: "audio/mpeg" },
];
