import { match, P } from "ts-pattern";

import {
  OUTBOX_ABANDONED_CLAIM_ERROR,
  OUTBOX_FAILURE_REASONS,
  OUTBOX_MAX_ERROR_LENGTH,
} from "../outbox.constants";

import type { OutboxFailureReason } from "../outbox.types";

/** Turns whatever a delivery threw into the text stored as the event's last error. */
export const toOutboxErrorMessage = (error: unknown): string =>
  match(error)
    .with(P.string, (message) => message)
    .with(P.instanceOf(Error), ({ message }) => message)
    .otherwise(stringifyThrownValue)
    .slice(0, OUTBOX_MAX_ERROR_LENGTH);

export const describeInvalidPayload = (eventType: string) => `Invalid ${eventType} payload`;

/** Names the reason behind a stored error, whose own text can quote personal data. */
export const getOutboxFailureReason = (
  eventType: string,
  lastError: string | null,
): OutboxFailureReason =>
  match(lastError)
    .with(OUTBOX_ABANDONED_CLAIM_ERROR, () => OUTBOX_FAILURE_REASONS.CLAIM_ABANDONED)
    .with(describeInvalidPayload(eventType), () => OUTBOX_FAILURE_REASONS.INVALID_PAYLOAD)
    .otherwise(() => OUTBOX_FAILURE_REASONS.DELIVERY_FAILED);

const stringifyThrownValue = (thrownValue: unknown): string => {
  try {
    return JSON.stringify(thrownValue) ?? String(thrownValue);
  } catch {
    return String(thrownValue);
  }
};
