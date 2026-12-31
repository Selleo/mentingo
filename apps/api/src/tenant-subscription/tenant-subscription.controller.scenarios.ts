import {
  SUBSCRIPTION_CANCELLATION_EFFECTS,
  SUBSCRIPTION_CURRENCIES,
  SUBSCRIPTION_INTERVALS,
  SUBSCRIPTION_ORDER_FULFILLMENTS,
  SUBSCRIPTION_ORDER_KINDS,
  SUBSCRIPTION_ORDER_PAYMENTS,
  SUBSCRIPTION_PAYMENT_PAGES,
  SUBSCRIPTION_PLUGINS,
} from "@repo/shared";

const ORDER_ID = "0b7d1c1e-55b5-4f0c-8d6c-5f7e6f0f8a30";
const PAYMENT_PAGE_URL = "https://pay.example.test/session";

export const SELECTION = {
  interval: SUBSCRIPTION_INTERVALS.MONTHLY,
  seats: 80,
  pluginIds: [SUBSCRIPTION_PLUGINS.COMPETENCIES],
};

const COMPANY_DETAILS = {
  companyName: "Example sp. z o.o.",
  countryCode: "PL",
  address: "ul. Prosta 1, 00-001 Warszawa",
  taxId: "5260250274",
  billingEmail: "billing@example.test",
  language: "pl",
};

const ORDER = {
  selection: SELECTION,
  confirmation: {
    expectedGrossMinor: 146_801,
    acceptedDocuments: ["a".repeat(64)],
    soleTrader: null,
  },
};

const CHANGE = {
  selection: SELECTION,
  expectedNowGrossMinor: 12_437,
  expectedRenewalGrossMinor: 146_801,
};

const CANCELLATION = {
  cancellation: {
    subscriptionId: "0b7d1c1e-55b5-4f0c-8d6c-5f7e6f0f8a20",
    effect: SUBSCRIPTION_CANCELLATION_EFFECTS.AT_PERIOD_END,
    currentPeriodEndsAt: "2027-02-10T10:00:00.000Z",
  },
};

export const ORDER_OUTCOME = {
  id: ORDER_ID,
  kind: SUBSCRIPTION_ORDER_KINDS.CHANGE,
  payment: SUBSCRIPTION_ORDER_PAYMENTS.EXPIRED,
  fulfillment: SUBSCRIPTION_ORDER_FULFILLMENTS.NONE,
  charged: { currency: SUBSCRIPTION_CURRENCIES.PLN, grossMinor: 12_437 },
  firstChargeAt: null,
};

const QUOTE = {
  currency: SUBSCRIPTION_CURRENCIES.PLN,
  platformMinor: 108_500,
  plugins: [{ pluginId: SUBSCRIPTION_PLUGINS.COMPETENCIES, amountMinor: 10_850 }],
  totalMinor: 119_350,
  vatBasisPoints: 2_300,
  vatMinor: 27_451,
  grossMinor: 146_801,
  renewsAt: "2027-02-10T10:00:00.000Z",
};

const CHANGE_QUOTE = {
  currency: SUBSCRIPTION_CURRENCIES.PLN,
  vatBasisPoints: 2_300,
  now: {
    seats: 80,
    pluginIds: [SUBSCRIPTION_PLUGINS.COMPETENCIES],
    platformMinor: 9_193,
    plugins: [{ pluginId: SUBSCRIPTION_PLUGINS.COMPETENCIES, amountMinor: 919 }],
    totalMinor: 10_112,
    vatMinor: 2_325,
    grossMinor: 12_437,
  },
  renewal: { ...SELECTION, startsAt: "2027-02-10T10:00:00.000Z", grossMinor: 146_801 },
};

/** Requests that only read a price, which support staff may do as well. */
export const PRICE_REQUESTS = [
  { route: "quote", action: "quote", body: SELECTION, answer: QUOTE },
  { route: "change-quote", action: "change-quote", body: SELECTION, answer: CHANGE_QUOTE },
];

/** Requests that lead to a page of the payment provider. */
export const PAYMENT_REQUESTS = [
  {
    route: "checkout",
    action: "checkout",
    body: ORDER,
    sent: ORDER,
    namesCustomer: true,
    answer: { orderId: ORDER_ID, checkoutUrl: PAYMENT_PAGE_URL },
  },
  {
    route: "change",
    action: "change",
    body: CHANGE,
    sent: CHANGE,
    namesCustomer: true,
    answer: { orderId: ORDER_ID, checkoutUrl: PAYMENT_PAGE_URL },
  },
  {
    route: "payment-page",
    action: "payment-page",
    body: { purpose: SUBSCRIPTION_PAYMENT_PAGES.PAY_OVERDUE },
    sent: { purpose: SUBSCRIPTION_PAYMENT_PAGES.PAY_OVERDUE },
    namesCustomer: false,
    answer: { url: PAYMENT_PAGE_URL },
  },
  {
    route: "checkout",
    action: "checkout",
    body: { ...ORDER, invitationId: "0b7d1c1e-55b5-4f0c-8d6c-5f7e6f0f8a10" },
    sent: { ...ORDER, invitationId: "0b7d1c1e-55b5-4f0c-8d6c-5f7e6f0f8a10" },
    namesCustomer: true,
    answer: { orderId: ORDER_ID, checkoutUrl: PAYMENT_PAGE_URL },
  },
];

/** Requests answered with the subscription as it is afterwards. */
export const SUBSCRIPTION_REQUESTS = [
  {
    method: "put" as const,
    route: "company-details",
    action: "account",
    body: COMPANY_DETAILS,
    sent: { account: COMPANY_DETAILS },
  },
  {
    method: "post" as const,
    route: "cancel",
    action: "cancel",
    body: CANCELLATION,
    sent: CANCELLATION,
  },
  { method: "post" as const, route: "resume", action: "resume", body: undefined, sent: {} },
];

export const ALL_REQUESTS = [
  { method: "get" as const, route: "", body: undefined },
  { method: "get" as const, route: `orders/${ORDER_ID}`, body: undefined },
  ...PRICE_REQUESTS.map(({ route, body }) => ({ method: "post" as const, route, body })),
  ...PAYMENT_REQUESTS.map(({ route, body }) => ({ method: "post" as const, route, body })),
  ...SUBSCRIPTION_REQUESTS.map(({ method, route, body }) => ({ method, route, body })),
];

export const CUSTOMER_DECISIONS = [
  ...PAYMENT_REQUESTS.map(({ route, body }) => ({ method: "post" as const, route, body })),
  ...SUBSCRIPTION_REQUESTS.map(({ method, route, body }) => ({ method, route, body })),
];

const UNAVAILABLE = "tenantSubscription.errors.unavailable";

export const REFUSALS = [
  {
    description: "a changed price",
    answer: { status: 409, body: { code: "PRICE_CHANGED" } },
    expected: { status: 409, message: "tenantSubscription.errors.priceChanged" },
  },
  {
    description: "a cancellation that would do something else by now",
    answer: { status: 409, body: { code: "CANCELLATION_CHANGED" } },
    expected: { status: 409, message: "tenantSubscription.errors.cancellationChanged" },
  },
  {
    description: "a period that is already paid by invoice",
    answer: { status: 409, body: { code: "INVOICED_PERIOD_RUNNING" } },
    expected: { status: 409, message: "tenantSubscription.errors.invoicedPeriodRunning" },
  },
  {
    description: "an order of nobody here",
    answer: { status: 404, body: { code: "ORDER_NOT_FOUND" } },
    expected: { status: 404, message: "tenantSubscription.errors.orderNotFound" },
  },
  {
    description: "invalid details",
    answer: { status: 400, body: { code: "INVALID_DETAILS" } },
    expected: { status: 400, message: "tenantSubscription.errors.invalidDetails" },
  },
  {
    description: "an unknown reason, without repeating it",
    answer: { status: 409, body: { code: "SOMETHING_INTERNAL", error: "secret detail" } },
    expected: { status: 503, message: UNAVAILABLE },
  },
  {
    description: "a failure",
    answer: { status: 500, body: "secret detail" },
    expected: { status: 503, message: UNAVAILABLE },
  },
  {
    description: "a redirect, without following it",
    answer: { status: 302, body: "" },
    expected: { status: 503, message: UNAVAILABLE },
  },
  {
    description: "a payment page that is not HTTPS",
    answer: {
      status: 200,
      body: { orderId: ORDER_ID, checkoutUrl: "http://pay.example.test/session" },
    },
    expected: { status: 503, message: UNAVAILABLE },
  },
  {
    description: "no such service",
    answer: { status: 404, body: "Not found" },
    expected: { status: 503, message: UNAVAILABLE },
  },
];

export const INVALID_CHANGES = [
  { description: "no seats", body: { ...CHANGE, selection: { ...SELECTION, seats: 0 } } },
  { description: "part of a seat", body: { ...CHANGE, selection: { ...SELECTION, seats: 1.5 } } },
  {
    description: "an unknown plugin",
    body: { ...CHANGE, selection: { ...SELECTION, pluginIds: ["unknown"] } },
  },
  { description: "no expected price", body: { selection: SELECTION } },
];
