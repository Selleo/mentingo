import type { InternalAxiosRequestConfig } from "axios";

/**
 * API routes that write course content, the only requests whose IDs are sent to a course draft.
 * Every other request, learners' quiz attempts and lesson uploads included, is left as it is.
 */
const COURSE_AUTHORING_WRITE_ROUTES = [
  /^\/api\/chapter(\/[^/]+)?$/,
  /^\/api\/lesson$/,
  /^\/api\/lesson\/(beta-create-lesson|beta-update-lesson)(\/(ai|quiz|live))?$/,
  /^\/api\/lesson\/(create-lesson\/embed|update-lesson\/embed\/[^/]+)$/,
  /^\/api\/lesson\/(initialize-lesson-context|upload-files-to-lesson|ai-mentor\/avatar|update-lesson-display-order)$/,
  /^\/api\/lesson\/[^/]+\/live-training$/,
  /^\/api\/lesson\/[^/]+\/(ai-judge-configuration|ai-mentor-configuration)(\/.+)?$/,
  /^\/api\/ai\/(judge-configuration|mentor-configuration)\/.+$/,
  /^\/api\/ingestion\/.+$/,
  /^\/api\/resource-library\/assets\/.+$/,
  /^\/api\/file$/,
  /^\/api\/file\/videos\/.+$/,
  /^\/api\/course\/(beta-create-language|language|generate-translations)\/[^/]+$/,
  /^\/api\/course\/[^/]+\/translation-job$/,
  /^\/api\/luma\/authoring\/.+$/,
] as const;

const isWrite = (config: InternalAxiosRequestConfig) =>
  Boolean(config.method) && config.method?.toLowerCase() !== "get";

const pathOf = (url: string | undefined) => (url ?? "").split("?")[0];

export const isCourseAuthoringWrite = (config: InternalAxiosRequestConfig) =>
  isWrite(config) && COURSE_AUTHORING_WRITE_ROUTES.some((route) => route.test(pathOf(config.url)));
