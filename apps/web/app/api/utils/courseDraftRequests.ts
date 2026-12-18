import { AxiosError } from "axios";

import { isCourseAuthoringWrite } from "./courseAuthoringWriteRoutes";
import {
  beginDraftWrite,
  hasDraftIds,
  hasDraftStarter,
  isDraftStarting,
  startRegisteredDrafts,
  waitForDraftStarts,
  withDraftIds,
} from "./courseDraftHandoff";

import type { ApiErrorResponse } from "../types";
import type { AxiosInstance, InternalAxiosRequestConfig } from "axios";

const DRAFT_REQUIRED_ERROR = "courseVersion.errors.draftRequired";

type DraftWriteConfig = InternalAxiosRequestConfig & {
  isDraftRetry?: boolean;
  endDraftWrite?: () => void;
};

const withDraftIdsInRequest = (config: InternalAxiosRequestConfig) => {
  if (!hasDraftIds()) return config;

  config.url = withDraftIds(config.url);
  config.params = withDraftIds(config.params);
  config.data = withDraftIds(config.data);

  return config;
};

export const isDraftRequiredError = (error: unknown) => {
  if (!(error instanceof AxiosError)) return false;

  const message = (error.response?.data as ApiErrorResponse | undefined)?.message;
  const messages = Array.isArray(message) ? message : [message];

  return messages.includes(DRAFT_REQUIRED_ERROR);
};

/**
 * Holds course content writes while a course draft is being started, then sends them to the
 * draft's copies of the rows they name. Reads and every other write are left alone, so earlier
 * versions can still be viewed and unrelated requests are never rewritten.
 */
export const sendWritesToDraft = async (config: DraftWriteConfig) => {
  if (!isCourseAuthoringWrite(config)) return config;

  if (isDraftStarting()) {
    config.endDraftWrite = beginDraftWrite();
    await waitForDraftStarts();
  }

  return withDraftIdsInRequest(config);
};

/** Call it with every finished request, so a write held for a draft stops being waited for. */
export const endDraftWriteOf = (config: DraftWriteConfig | undefined) => config?.endDraftWrite?.();

/**
 * A write refused because the course needs a draft starts the draft and is sent again to it,
 * once, so the change the editor made is not lost.
 */
export const retryWriteInDraft = async (error: unknown, instance: AxiosInstance) => {
  if (!isDraftRequiredError(error) || !(error instanceof AxiosError) || !error.config) return null;

  const config: DraftWriteConfig = error.config;
  if (config.isDraftRetry || !isCourseAuthoringWrite(config) || !hasDraftStarter()) return null;

  const endDraftWrite = beginDraftWrite();

  try {
    await startRegisteredDrafts();
    if (!hasDraftIds()) return null;

    config.isDraftRetry = true;

    return await instance.request(withDraftIdsInRequest(config));
  } finally {
    endDraftWrite();
  }
};
