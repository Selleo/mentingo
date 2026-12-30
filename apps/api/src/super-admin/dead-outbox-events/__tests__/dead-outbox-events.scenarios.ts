import { OUTBOX_ABANDONED_CLAIM_ERROR, OUTBOX_FAILURE_REASONS } from "src/outbox/outbox.constants";
import { describeInvalidPayload } from "src/outbox/utils/outbox-error.utils";

export const DEAD_EVENT_TYPE = "NativeArchiveExportedEvent";

export const SUCCEEDED_HANDLER = "SucceededHandler";

export const PRIVATE_HANDLER_ERROR =
  "WelcomeEmailHandler: Failed query: insert into users params: private-recipient@example.com";

export const FAILURE_REASON_CASES = [
  {
    failure: "a handler error",
    lastError: PRIVATE_HANDLER_ERROR,
    expectedReason: OUTBOX_FAILURE_REASONS.DELIVERY_FAILED,
  },
  {
    failure: "an abandoned claim",
    lastError: OUTBOX_ABANDONED_CLAIM_ERROR,
    expectedReason: OUTBOX_FAILURE_REASONS.CLAIM_ABANDONED,
  },
  {
    failure: "an invalid payload",
    lastError: describeInvalidPayload(DEAD_EVENT_TYPE),
    expectedReason: OUTBOX_FAILURE_REASONS.INVALID_PAYLOAD,
  },
  {
    failure: "a missing error",
    lastError: null,
    expectedReason: OUTBOX_FAILURE_REASONS.DELIVERY_FAILED,
  },
];

export const ENDPOINTS = {
  LIST: "list",
  REPLAY: "replay",
} as const;

export const DENIED_ACCESS_CASES = [
  { endpoint: ENDPOINTS.LIST, actor: "an administrator of another organization", isAdmin: true },
  { endpoint: ENDPOINTS.REPLAY, actor: "an administrator of another organization", isAdmin: true },
  { endpoint: ENDPOINTS.LIST, actor: "a user who cannot manage tenants", isAdmin: false },
  { endpoint: ENDPOINTS.REPLAY, actor: "a user who cannot manage tenants", isAdmin: false },
];

export const REPLAY_LIMIT_CASES = [
  { eventCount: 0, expectedStatus: 400 },
  { eventCount: 100, expectedStatus: 200 },
  { eventCount: 101, expectedStatus: 400 },
];
