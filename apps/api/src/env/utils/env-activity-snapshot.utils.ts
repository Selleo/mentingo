import { SERVICE_GROUPS } from "src/env/env.config";
import { LOGIN_METHOD_ENV_KEYS } from "src/env/login-methods.constants";

import type { UpdateEnvActivityDetails } from "src/events/env/update-env.event";

export const ENV_ACTIVITY_SECRET_STATES = {
  NOT_SET: "not_set",
  SET: "set",
  CHANGED: "changed",
} as const;

/** Login method switches are plain booleans, so their values can be shown in the activity log. */
const PLAIN_TEXT_ENV_KEYS = new Set<string>(
  Object.values(LOGIN_METHOD_ENV_KEYS).flatMap(({ enabledFlag, publicEnabledFlag }) =>
    publicEnabledFlag ? [enabledFlag, publicEnabledFlag] : [enabledFlag],
  ),
);

const hasValue = (value: string | null | undefined): value is string => Boolean(value?.trim());

const describeSecretBefore = (previousValue: string | null) =>
  hasValue(previousValue) ? ENV_ACTIVITY_SECRET_STATES.SET : ENV_ACTIVITY_SECRET_STATES.NOT_SET;

const describeSecretAfter = (previousValue: string | null, updatedValue: string | null) => {
  if (!hasValue(updatedValue)) return ENV_ACTIVITY_SECRET_STATES.NOT_SET;
  if (hasValue(previousValue) && previousValue !== updatedValue) {
    return ENV_ACTIVITY_SECRET_STATES.CHANGED;
  }

  return ENV_ACTIVITY_SECRET_STATES.SET;
};

const findIntegrationNames = (envNames: string[]) =>
  Object.entries(SERVICE_GROUPS)
    .filter(([, groupEnvNames]) => groupEnvNames.some((name) => envNames.includes(name)))
    .map(([integrationName]) => integrationName);

/**
 * Builds activity log snapshots of env values without exposing secrets: login method switches keep
 * their value, every other key is reduced to whether it is set, and whether a set value changed.
 */
export const buildEnvActivityDetails = (
  envNames: string[],
  previousValues: Map<string, string | null>,
  updatedValues: Map<string, string | null>,
): UpdateEnvActivityDetails => {
  const previousSnapshot: Record<string, string> = {};
  const updatedSnapshot: Record<string, string> = {};

  for (const envName of envNames) {
    const previousValue = previousValues.get(envName) ?? null;
    const updatedValue = updatedValues.get(envName) ?? null;

    if (PLAIN_TEXT_ENV_KEYS.has(envName)) {
      previousSnapshot[envName] = previousValue ?? "";
      updatedSnapshot[envName] = updatedValue ?? "";
      continue;
    }

    previousSnapshot[envName] = describeSecretBefore(previousValue);
    updatedSnapshot[envName] = describeSecretAfter(previousValue, updatedValue);
  }

  const integrationNames = findIntegrationNames(envNames);

  return {
    previousValues: previousSnapshot,
    updatedValues: updatedSnapshot,
    ...(integrationNames.length && { context: { integration: integrationNames.join(", ") } }),
  };
};
