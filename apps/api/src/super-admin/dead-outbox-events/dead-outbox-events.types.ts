import type { DeadOutboxEventsResponse } from "./dead-outbox-events.schema";

export type StoredDeadOutboxEvent = Omit<DeadOutboxEventsResponse[number], "failureReason"> & {
  /** Quotes handler errors, which can hold personal data, so it never leaves the API. */
  lastError: string | null;
};
