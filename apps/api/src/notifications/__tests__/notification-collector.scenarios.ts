export const SOURCE_EVENT_ID = "source-event-1";

export const COLLECTOR_REJECTION_KINDS = {
  OUTSIDE_COLLECTOR_CONTEXT: "outsideCollectorContext",
  MISSING_TEMPLATE: "missingTemplate",
  FOREIGN_TENANT: "foreignTenant",
} as const;

export type CollectorRejectionKind =
  (typeof COLLECTOR_REJECTION_KINDS)[keyof typeof COLLECTOR_REJECTION_KINDS];

export const COLLECTOR_CAPTURE_TARGETS = {
  RECIPIENT: "recipient",
  ITEM: "item",
} as const;

export type CollectorCaptureTarget =
  (typeof COLLECTOR_CAPTURE_TARGETS)[keyof typeof COLLECTOR_CAPTURE_TARGETS];

export const COLLECTOR_REJECTIONS = [
  {
    case: "a recipient is captured outside a collector",
    kind: COLLECTOR_REJECTION_KINDS.OUTSIDE_COLLECTOR_CONTEXT,
    target: COLLECTOR_CAPTURE_TARGETS.RECIPIENT,
    expectedError: "Notification preparation requires a collector context",
  },
  {
    case: "an item is captured outside a collector",
    kind: COLLECTOR_REJECTION_KINDS.OUTSIDE_COLLECTOR_CONTEXT,
    target: COLLECTOR_CAPTURE_TARGETS.ITEM,
    expectedError: "Notification preparation requires a collector context",
  },
  {
    case: "a recipient is captured without a template",
    kind: COLLECTOR_REJECTION_KINDS.MISSING_TEMPLATE,
    target: COLLECTOR_CAPTURE_TARGETS.RECIPIENT,
    expectedError: "Notification preparation requires a template field contract",
  },
  {
    case: "an item is captured without a template",
    kind: COLLECTOR_REJECTION_KINDS.MISSING_TEMPLATE,
    target: COLLECTOR_CAPTURE_TARGETS.ITEM,
    expectedError: "Notification preparation requires a template field contract",
  },
  {
    case: "a recipient belongs to another tenant",
    kind: COLLECTOR_REJECTION_KINDS.FOREIGN_TENANT,
    target: COLLECTOR_CAPTURE_TARGETS.RECIPIENT,
    expectedError: "Notification recipients must belong to the originating tenant",
  },
  {
    case: "an item belongs to another tenant",
    kind: COLLECTOR_REJECTION_KINDS.FOREIGN_TENANT,
    target: COLLECTOR_CAPTURE_TARGETS.ITEM,
    expectedError: "Notification recipients must belong to the originating tenant",
  },
] as const;
