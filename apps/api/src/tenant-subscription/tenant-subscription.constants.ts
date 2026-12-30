/** What this installation may ask Mission Control about a tenant's subscription. */
export const SUBSCRIPTION_BILLING_ACTIONS = {
  OVERVIEW: "overview",
  ACCOUNT: "account",
  QUOTE: "quote",
  CHECKOUT: "checkout",
  CHANGE_QUOTE: "change-quote",
  CHANGE: "change",
  CANCEL: "cancel",
  RESUME: "resume",
  PAYMENT_PAGE: "payment-page",
  ORDER: "order",
} as const;

export type SubscriptionBillingAction =
  (typeof SUBSCRIPTION_BILLING_ACTIONS)[keyof typeof SUBSCRIPTION_BILLING_ACTIONS];

export const SUBSCRIPTION_BILLING_METHODS = {
  [SUBSCRIPTION_BILLING_ACTIONS.OVERVIEW]: "GET",
  [SUBSCRIPTION_BILLING_ACTIONS.ACCOUNT]: "PUT",
  [SUBSCRIPTION_BILLING_ACTIONS.QUOTE]: "POST",
  [SUBSCRIPTION_BILLING_ACTIONS.CHECKOUT]: "POST",
  [SUBSCRIPTION_BILLING_ACTIONS.CHANGE_QUOTE]: "POST",
  [SUBSCRIPTION_BILLING_ACTIONS.CHANGE]: "POST",
  [SUBSCRIPTION_BILLING_ACTIONS.CANCEL]: "POST",
  [SUBSCRIPTION_BILLING_ACTIONS.RESUME]: "POST",
  [SUBSCRIPTION_BILLING_ACTIONS.PAYMENT_PAGE]: "POST",
  [SUBSCRIPTION_BILLING_ACTIONS.ORDER]: "POST",
} as const;

export const SUBSCRIPTION_BILLING_TIMEOUT_MS = 10_000;
/** Mission Control talks to the payment provider before it answers. */
export const SUBSCRIPTION_PAYMENT_TIMEOUT_MS = 30_000;

export const TENANT_SUBSCRIPTION_ERRORS = {
  UNAVAILABLE: "tenantSubscription.errors.unavailable",
  SUPPORT_MODE_BLOCKED: "tenantSubscription.errors.supportModeBlocked",
} as const;

const PURCHASES_UNAVAILABLE = "tenantSubscription.errors.purchasesUnavailable";
const INVALID_DETAILS = "tenantSubscription.errors.invalidDetails";

/** Mission Control's refusals, by the code it sends. Codes missing here mean a fault, not a customer's mistake. */
export const SUBSCRIPTION_REFUSAL_MESSAGES = new Map<string, string>([
  ["ACCOUNT_REQUIRED", "tenantSubscription.errors.accountRequired"],
  ["ACCOUNT_LOCKED", "tenantSubscription.errors.accountLocked"],
  ["ACCOUNT_LOCKED_BY_PAYMENT", "tenantSubscription.errors.accountLockedByPayment"],
  ["ALREADY_SUBSCRIBED", "tenantSubscription.errors.alreadySubscribed"],
  ["APPROVAL_REQUIRED", "tenantSubscription.errors.approvalRequired"],
  ["CANCELLATION_CHANGED", "tenantSubscription.errors.cancellationChanged"],
  ["CHANGES_UNAVAILABLE", "tenantSubscription.errors.changesUnavailable"],
  ["CHECKOUT_BEING_PREPARED", "tenantSubscription.errors.checkoutBeingPrepared"],
  ["COUNTRY_NOT_SUPPORTED", "tenantSubscription.errors.countryNotSupported"],
  ["INVALID_DETAILS", INVALID_DETAILS],
  ["INVALID_POLISH_TAX_ID", "tenantSubscription.errors.invalidPolishTaxId"],
  ["INVALID_SEATS", INVALID_DETAILS],
  ["INVITATION_CHANGED", "tenantSubscription.errors.invitationChanged"],
  ["INVOICED_PERIOD_RUNNING", "tenantSubscription.errors.invoicedPeriodRunning"],
  ["LEGAL_DOCUMENTS_CHANGED", "tenantSubscription.errors.legalDocumentsChanged"],
  ["NO_SUBSCRIPTION", "tenantSubscription.errors.noSubscription"],
  ["NOTHING_OVERDUE", "tenantSubscription.errors.nothingOverdue"],
  ["NOTHING_TO_CHANGE", "tenantSubscription.errors.nothingToChange"],
  ["NOTHING_TO_PAY", PURCHASES_UNAVAILABLE],
  ["NOT_SELF_SERVE", PURCHASES_UNAVAILABLE],
  ["ORDER_NOT_FOUND", "tenantSubscription.errors.orderNotFound"],
  ["ORGANIZATION_UNREACHABLE", PURCHASES_UNAVAILABLE],
  ["PAY_OVERDUE_FIRST", "tenantSubscription.errors.payOverdueFirst"],
  ["PAYMENT_BEING_CONFIRMED", "tenantSubscription.errors.paymentBeingConfirmed"],
  ["PHISHING_NOT_SET_UP", "tenantSubscription.errors.phishingNotSetUp"],
  ["PRICE_CHANGED", "tenantSubscription.errors.priceChanged"],
  ["PURCHASES_UNAVAILABLE", PURCHASES_UNAVAILABLE],
  ["RENEWAL_IN_PROGRESS", "tenantSubscription.errors.renewalInProgress"],
  ["RESUME_FIRST", "tenantSubscription.errors.resumeFirst"],
  ["SEATS_BELOW_USERS", "tenantSubscription.errors.seatsBelowUsers"],
  ["SEATS_NEED_QUOTE", "tenantSubscription.errors.seatsNeedQuote"],
  ["USERS_UNKNOWN", "tenantSubscription.errors.usersUnknown"],
]);
