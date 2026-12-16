import { AxiosError } from "axios";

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
const START_DRAFT_PATH_REGEX = /\/api\/course\/[^/]+\/versions\/draft$/;

type DraftWriteConfig = InternalAxiosRequestConfig & {
  isDraftRetry?: boolean;
  endDraftWrite?: () => void;
};

const isWrite = (config: InternalAxiosRequestConfig) =>
  Boolean(config.method) && config.method?.toLowerCase() !== "get";

const isDraftStartRequest = (config: InternalAxiosRequestConfig) =>
  START_DRAFT_PATH_REGEX.test(config.url ?? "");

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
 * Holds writes while a course draft is being started, then sends them to the draft's copies of
 * the rows they name. Reads are left alone, so earlier versions can still be viewed.
 */
export const sendWritesToDraft = async (config: DraftWriteConfig) => {
  if (!isWrite(config) || isDraftStartRequest(config)) return config;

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
  if (config.isDraftRetry || !hasDraftStarter()) return null;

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
