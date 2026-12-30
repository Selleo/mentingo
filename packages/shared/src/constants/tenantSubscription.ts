export const SUBSCRIPTION_INTERVALS = {
  MONTHLY: "monthly",
  YEARLY: "yearly",
} as const;

export type SubscriptionInterval =
  (typeof SUBSCRIPTION_INTERVALS)[keyof typeof SUBSCRIPTION_INTERVALS];

export const SUBSCRIPTION_STATUSES = {
  ACTIVE: "active",
  CANCELLING: "cancelling",
  PAST_DUE: "past_due",
  ENDED: "ended",
} as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[keyof typeof SUBSCRIPTION_STATUSES];

export const SUBSCRIPTION_PLUGINS = {
  COMPETENCIES: "competencies",
  PHISHING: "phishing",
  CONTENT_MARKETPLACE: "content-marketplace",
} as const;

export type SubscriptionPlugin = (typeof SUBSCRIPTION_PLUGINS)[keyof typeof SUBSCRIPTION_PLUGINS];

export const SUBSCRIPTION_CURRENCIES = {
  EUR: "EUR",
  PLN: "PLN",
} as const;

export const SUBSCRIPTION_LEGAL_DOCUMENTS = {
  TERMS: "terms",
  DATA_PROCESSING: "data_processing",
} as const;

/** When plugins added to a running subscription are switched on. */
export const SUBSCRIPTION_PLUGIN_STARTS = {
  NOW: "now",
  NEXT_PAYMENT: "next_payment",
} as const;

export type SubscriptionPluginStart =
  (typeof SUBSCRIPTION_PLUGIN_STARTS)[keyof typeof SUBSCRIPTION_PLUGIN_STARTS];

/** What cancelling does at the moment it is confirmed. */
export const SUBSCRIPTION_CANCELLATION_EFFECTS = {
  AT_PERIOD_END: "at_period_end",
  /** A renewal is unpaid, so there is no paid period left to use. */
  IMMEDIATE: "immediate",
} as const;

export const SUBSCRIPTION_ORDER_KINDS = {
  PURCHASE: "purchase",
  CHANGE: "change",
} as const;

export const SUBSCRIPTION_ORDER_PAYMENTS = {
  PENDING: "pending",
  PAID: "paid",
  /** Accepted without a charge; the first one comes later. */
  SCHEDULED: "scheduled",
  FAILED: "failed",
  EXPIRED: "expired",
} as const;

export const SUBSCRIPTION_ORDER_FULFILLMENTS = {
  PENDING: "pending",
  FULFILLED: "fulfilled",
  /** Paid but not given; the Mentingo team refunds or credits it. */
  UNDER_REVIEW: "under_review",
  SETTLED: "settled",
  /** Nothing was bought. */
  NONE: "none",
} as const;

/** Pages of the payment provider that a customer can be sent to while a subscription runs. */
export const SUBSCRIPTION_PAYMENT_PAGES = {
  PAY_OVERDUE: "pay_overdue",
  CHANGE_PAYMENT_METHOD: "change_payment_method",
} as const;

export type SubscriptionPaymentPage =
  (typeof SUBSCRIPTION_PAYMENT_PAGES)[keyof typeof SUBSCRIPTION_PAYMENT_PAGES];

export const COMPANY_DETAILS_LIMITS = {
  COMPANY_NAME: { MIN: 2, MAX: 150 },
  ADDRESS: { MIN: 5, MAX: 300 },
  TAX_ID: { MIN: 4, MAX: 30 },
  EMAIL: { MAX: 160 },
} as const;

/** Companies outside these countries cannot buy online, because their VAT rules differ. */
export const SUBSCRIPTION_COUNTRY_CODES = [
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FR",
  "GR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
] as const;
