export const CONFIGURED_ANALYTICS_SECRET = "analytics-test-secret";

export const ANALYTICS_SECRET_REJECTION_KINDS = {
  MISSING_HEADER: "missingHeader",
  MISMATCHED_SECRET: "mismatchedSecret",
  UNCONFIGURED_SECRET: "unconfiguredSecret",
} as const;

export type AnalyticsSecretRejectionKind =
  (typeof ANALYTICS_SECRET_REJECTION_KINDS)[keyof typeof ANALYTICS_SECRET_REJECTION_KINDS];

export const ANALYTICS_SECRET_REJECTIONS = [
  {
    case: "the secret header is missing",
    kind: ANALYTICS_SECRET_REJECTION_KINDS.MISSING_HEADER,
  },
  {
    case: "the secret header does not match",
    kind: ANALYTICS_SECRET_REJECTION_KINDS.MISMATCHED_SECRET,
  },
  {
    case: "no secret is configured",
    kind: ANALYTICS_SECRET_REJECTION_KINDS.UNCONFIGURED_SECRET,
  },
] as const;
