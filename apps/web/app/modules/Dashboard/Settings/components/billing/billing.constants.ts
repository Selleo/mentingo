import { SUPPORTED_LANGUAGES } from "@repo/shared";

/** Set by the payment page's return addresses. */
export const CHECKOUT_QUERY_PARAM = "checkout";

/** Names the order that the payment page belonged to. */
export const CHECKOUT_ORDER_QUERY_PARAM = "order";

export const CHECKOUT_OUTCOMES = {
  RETURNED: "returned",
  CANCELLED: "cancelled",
} as const;

export const BILLING_NOTICE_TONES = {
  INFO: "info",
  SUCCESS: "success",
  WARNING: "warning",
} as const;

export const BILLING_DATE_PATTERN = "d MMM yyyy";
/** The languages billing emails and legal documents exist in. */
export const BILLING_LANGUAGES = {
  PL: SUPPORTED_LANGUAGES.PL,
  EN: SUPPORTED_LANGUAGES.EN,
} as const;

/** With the time, for the moment access stops. */
export const BILLING_MOMENT_PATTERN = "d MMM yyyy, HH:mm";

export const SUBSCRIPTION_VIEWS = {
  DETAILS: "details",
  CHANGE: "change",
  CHANGE_SUMMARY: "change_summary",
  CANCELLATION: "cancellation",
} as const;
