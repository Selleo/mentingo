import { BadRequestException } from "@nestjs/common";
import { SCORM_COMPLETION_STATUS, SCORM_SUCCESS_STATUS } from "@repo/shared";
import { match } from "ts-pattern";

import {
  SCORM_1_2_ALLOWED_RUNTIME_KEY_PATTERNS,
  SCORM_1_2_CMI_KEYS,
  SCORM_1_2_INITIAL_ENTRY,
  SCORM_1_2_LESSON_STATUS,
  SCORM_1_2_VALUE_LIMITS,
} from "../scorm-runtime.constants";
import { addScorm12Times, SCORM_ZERO_TIME } from "../scorm-time";

import type { ScormRuntimeValues, StoredScormRuntimeState } from "../scorm.types";
import type { ScormCompletionStatus, ScormSuccessStatus } from "@repo/shared";

const RETAKE_RESET_SCORE_KEYS = [
  SCORM_1_2_CMI_KEYS.SCORE_RAW,
  SCORM_1_2_CMI_KEYS.SCORE_MIN,
  SCORM_1_2_CMI_KEYS.SCORE_MAX,
];

export const toScormRuntimeValues = (rawCmiJson: unknown): ScormRuntimeValues => {
  if (!rawCmiJson || typeof rawCmiJson !== "object" || Array.isArray(rawCmiJson)) return {};

  return Object.fromEntries(
    Object.entries(rawCmiJson).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
};

export const buildInitialRuntimeState = (rawCmiJson: unknown, isResume: boolean) => {
  const runtimeValues = toScormRuntimeValues(rawCmiJson);

  return {
    [SCORM_1_2_CMI_KEYS.LESSON_STATUS]:
      runtimeValues[SCORM_1_2_CMI_KEYS.LESSON_STATUS] ?? SCORM_1_2_LESSON_STATUS.NOT_ATTEMPTED,
    [SCORM_1_2_CMI_KEYS.ENTRY]: getInitialEntry(isResume),
    [SCORM_1_2_CMI_KEYS.TOTAL_TIME]:
      runtimeValues[SCORM_1_2_CMI_KEYS.TOTAL_TIME] ?? SCORM_ZERO_TIME,
    ...runtimeValues,
  };
};

const getInitialEntry = (isResume: boolean) =>
  isResume ? SCORM_1_2_INITIAL_ENTRY.RESUME : SCORM_1_2_INITIAL_ENTRY.NEW;

export const assertWritableRuntimeValues = (values: ScormRuntimeValues) => {
  for (const [key, value] of Object.entries(values)) {
    const isWritableKey = SCORM_1_2_ALLOWED_RUNTIME_KEY_PATTERNS.some((pattern) =>
      pattern.test(key),
    );

    if (!isWritableKey || value.length > getRuntimeValueMaxLength(key)) {
      throw new BadRequestException("adminScorm.errors.runtime.invalidCmiValue");
    }
  }
};

/**
 * Merges a commit into the stored runtime state. A completed SCO keeps its status unless the
 * learner explicitly restarts it, and finishing an attempt adds the session time to the total.
 */
export const mergeRuntimeCommit = (params: {
  storedState?: StoredScormRuntimeState;
  committedValues: ScormRuntimeValues;
  shouldRollupSessionTime: boolean;
}) => {
  const storedValues = toScormRuntimeValues(params.storedState?.rawCmiJson);
  const mergedValues = { ...storedValues, ...params.committedValues };

  if (
    !isRetakeReset(params.committedValues) &&
    wouldDowngradeCompletedStatus(
      params.storedState?.completionStatus,
      params.storedState?.successStatus,
      mergedValues[SCORM_1_2_CMI_KEYS.LESSON_STATUS],
    )
  ) {
    mergedValues[SCORM_1_2_CMI_KEYS.LESSON_STATUS] = storedValues[SCORM_1_2_CMI_KEYS.LESSON_STATUS];
  }

  if (params.shouldRollupSessionTime) {
    mergedValues[SCORM_1_2_CMI_KEYS.TOTAL_TIME] = addScorm12Times(
      params.storedState?.totalTime,
      mergedValues[SCORM_1_2_CMI_KEYS.SESSION_TIME],
    );
  }

  return mergedValues;
};

export const normalizeRuntimeState = (values: ScormRuntimeValues) => {
  const lessonStatus = values[SCORM_1_2_CMI_KEYS.LESSON_STATUS];

  return {
    completionStatus: resolveCompletionStatus(lessonStatus),
    successStatus: resolveSuccessStatus(lessonStatus),
    scoreRaw: normalizeNumericValue(values[SCORM_1_2_CMI_KEYS.SCORE_RAW]),
    scoreMin: normalizeNumericValue(values[SCORM_1_2_CMI_KEYS.SCORE_MIN]),
    scoreMax: normalizeNumericValue(values[SCORM_1_2_CMI_KEYS.SCORE_MAX]),
    lessonLocation: values[SCORM_1_2_CMI_KEYS.LESSON_LOCATION] ?? null,
    suspendData: values[SCORM_1_2_CMI_KEYS.SUSPEND_DATA] ?? null,
    sessionTime: values[SCORM_1_2_CMI_KEYS.SESSION_TIME] ?? null,
    totalTime: values[SCORM_1_2_CMI_KEYS.TOTAL_TIME] ?? null,
    entry: values[SCORM_1_2_CMI_KEYS.ENTRY] ?? null,
    exit: values[SCORM_1_2_CMI_KEYS.EXIT] ?? null,
  };
};

const getRuntimeValueMaxLength = (key: string) =>
  match(key)
    .with(SCORM_1_2_CMI_KEYS.SUSPEND_DATA, () => SCORM_1_2_VALUE_LIMITS.SUSPEND_DATA_MAX_LENGTH)
    .with(
      SCORM_1_2_CMI_KEYS.LESSON_LOCATION,
      () => SCORM_1_2_VALUE_LIMITS.LESSON_LOCATION_MAX_LENGTH,
    )
    .with(SCORM_1_2_CMI_KEYS.EXIT, () => SCORM_1_2_VALUE_LIMITS.EXIT_MAX_LENGTH)
    .otherwise(() => SCORM_1_2_VALUE_LIMITS.DEFAULT_MAX_LENGTH);

const isRetakeReset = (values: ScormRuntimeValues) =>
  values[SCORM_1_2_CMI_KEYS.LESSON_STATUS] === SCORM_1_2_LESSON_STATUS.NOT_ATTEMPTED &&
  RETAKE_RESET_SCORE_KEYS.every((key) => values[key] === "");

const wouldDowngradeCompletedStatus = (
  completionStatus: ScormCompletionStatus | undefined,
  successStatus: ScormSuccessStatus | undefined,
  nextLessonStatus: string | undefined,
) => {
  if (
    completionStatus !== SCORM_COMPLETION_STATUS.COMPLETED ||
    successStatus === SCORM_SUCCESS_STATUS.FAILED
  ) {
    return false;
  }

  const nextSuccessStatus = resolveSuccessStatus(nextLessonStatus);

  return (
    resolveCompletionStatus(nextLessonStatus) !== SCORM_COMPLETION_STATUS.COMPLETED ||
    nextSuccessStatus === SCORM_SUCCESS_STATUS.FAILED ||
    (successStatus === SCORM_SUCCESS_STATUS.PASSED &&
      nextSuccessStatus !== SCORM_SUCCESS_STATUS.PASSED)
  );
};

const normalizeNumericValue = (value?: string) => {
  const trimmedValue = value?.trim();

  if (!trimmedValue || !/^[+-]?\d+(\.\d+)?$/u.test(trimmedValue)) return null;

  return trimmedValue;
};

const resolveCompletionStatus = (lessonStatus?: string) =>
  match(lessonStatus)
    .with(
      SCORM_1_2_LESSON_STATUS.COMPLETED,
      SCORM_1_2_LESSON_STATUS.PASSED,
      SCORM_1_2_LESSON_STATUS.FAILED,
      () => SCORM_COMPLETION_STATUS.COMPLETED,
    )
    .with(SCORM_1_2_LESSON_STATUS.INCOMPLETE, () => SCORM_COMPLETION_STATUS.INCOMPLETE)
    .with(SCORM_1_2_LESSON_STATUS.NOT_ATTEMPTED, () => SCORM_COMPLETION_STATUS.NOT_ATTEMPTED)
    .otherwise(() => SCORM_COMPLETION_STATUS.UNKNOWN);

const resolveSuccessStatus = (lessonStatus?: string) =>
  match(lessonStatus)
    .with(SCORM_1_2_LESSON_STATUS.PASSED, () => SCORM_SUCCESS_STATUS.PASSED)
    .with(SCORM_1_2_LESSON_STATUS.FAILED, () => SCORM_SUCCESS_STATUS.FAILED)
    .otherwise(() => SCORM_SUCCESS_STATUS.UNKNOWN);
