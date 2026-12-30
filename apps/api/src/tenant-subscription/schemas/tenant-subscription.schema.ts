import {
  COMPANY_DETAILS_LIMITS,
  SUBSCRIPTION_CANCELLATION_EFFECTS,
  SUBSCRIPTION_CURRENCIES,
  SUBSCRIPTION_INTERVALS,
  SUBSCRIPTION_LEGAL_DOCUMENTS,
  SUBSCRIPTION_ORDER_FULFILLMENTS,
  SUBSCRIPTION_ORDER_KINDS,
  SUBSCRIPTION_ORDER_PAYMENTS,
  SUBSCRIPTION_PAYMENT_PAGES,
  SUBSCRIPTION_PLUGIN_STARTS,
  SUBSCRIPTION_PLUGINS,
  SUBSCRIPTION_STATUSES,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import { type Static, Type } from "@sinclair/typebox";

const HTTPS_URL_PATTERN = "^https://";
const SHA_256_PATTERN = "^[a-f0-9]{64}$";

const subscriptionPluginSchema = Type.Enum(SUBSCRIPTION_PLUGINS);
const subscriptionIntervalSchema = Type.Enum(SUBSCRIPTION_INTERVALS);
const subscriptionCurrencySchema = Type.Enum(SUBSCRIPTION_CURRENCIES);
const amountMinorSchema = Type.Integer({ minimum: 0 });

const pluginAmountsSchema = Type.Array(
  Type.Object({ pluginId: subscriptionPluginSchema, amountMinor: amountMinorSchema }),
);

export const companyDetailsSchema = Type.Object(
  {
    companyName: Type.String({
      minLength: COMPANY_DETAILS_LIMITS.COMPANY_NAME.MIN,
      maxLength: COMPANY_DETAILS_LIMITS.COMPANY_NAME.MAX,
    }),
    countryCode: Type.String({ pattern: "^[A-Z]{2}$" }),
    address: Type.String({
      minLength: COMPANY_DETAILS_LIMITS.ADDRESS.MIN,
      maxLength: COMPANY_DETAILS_LIMITS.ADDRESS.MAX,
    }),
    taxId: Type.String({
      minLength: COMPANY_DETAILS_LIMITS.TAX_ID.MIN,
      maxLength: COMPANY_DETAILS_LIMITS.TAX_ID.MAX,
    }),
    billingEmail: Type.String({ format: "email", maxLength: COMPANY_DETAILS_LIMITS.EMAIL.MAX }),
    language: Type.Enum(SUPPORTED_LANGUAGES),
  },
  { additionalProperties: false },
);

/** What the service already stores, which may predate the rules for new details. */
const storedCompanyDetailsSchema = Type.Object({
  companyName: Type.String(),
  countryCode: Type.String(),
  address: Type.String(),
  taxId: Type.String(),
  billingEmail: Type.String(),
  language: Type.String(),
});

const legalDocumentSchema = Type.Object({
  kind: Type.Enum(SUBSCRIPTION_LEGAL_DOCUMENTS),
  version: Type.String(),
  language: Type.String(),
  url: Type.String({ pattern: HTTPS_URL_PATTERN }),
  sha256: Type.String({ pattern: SHA_256_PATTERN }),
});

/** What cancelling does right now. The administrator confirms exactly this, so it is sent back unchanged. */
const subscriptionCancellationSchema = Type.Object(
  {
    subscriptionId: Type.String({ format: "uuid" }),
    effect: Type.Enum(SUBSCRIPTION_CANCELLATION_EFFECTS),
    currentPeriodEndsAt: Type.String({ format: "date-time" }),
  },
  { additionalProperties: false },
);

const subscriptionSchema = Type.Object({
  status: Type.Enum(SUBSCRIPTION_STATUSES),
  interval: subscriptionIntervalSchema,
  seats: Type.Integer(),
  pluginIds: Type.Array(subscriptionPluginSchema),
  currentPeriodEndsAt: Type.String(),
  renewalPrice: Type.Union([
    Type.Object({ currency: subscriptionCurrencySchema, grossMinor: amountMinorSchema }),
    Type.Null(),
  ]),
  accessEndsAt: Type.Union([Type.String(), Type.Null()]),
  scheduledChange: Type.Union([
    Type.Object({
      interval: subscriptionIntervalSchema,
      seats: Type.Integer(),
      pluginIds: Type.Array(subscriptionPluginSchema),
      effectiveAt: Type.String(),
    }),
    Type.Null(),
  ]),
  canBeChanged: Type.Boolean(),
  /** Set until the first payment, while the organization still uses the period it had before. */
  firstChargeAt: Type.Union([Type.String(), Type.Null()]),
  isFree: Type.Boolean(),
  /** Null when the subscription cannot be cancelled, for example because it already is. */
  cancellation: Type.Union([subscriptionCancellationSchema, Type.Null()]),
});

export const subscriptionQuoteSchema = Type.Object({
  currency: subscriptionCurrencySchema,
  platformMinor: amountMinorSchema,
  plugins: pluginAmountsSchema,
  totalMinor: amountMinorSchema,
  vatBasisPoints: Type.Integer({ minimum: 0 }),
  vatMinor: amountMinorSchema,
  grossMinor: amountMinorSchema,
  renewsAt: Type.String(),
});

/** An offer prepared for the organization. The first payment is taken when its current period ends. */
const subscriptionInvitationSchema = Type.Object({
  id: Type.String({ format: "uuid" }),
  interval: subscriptionIntervalSchema,
  seats: Type.Integer(),
  pluginIds: Type.Array(subscriptionPluginSchema),
  firstChargeAt: Type.String(),
  quote: subscriptionQuoteSchema,
});

export const subscriptionBillingSchema = Type.Object({
  account: Type.Union([
    Type.Composite([storedCompanyDetailsSchema, Type.Object({ isApproved: Type.Boolean() })]),
    Type.Null(),
  ]),
  suggestedAccount: Type.Union([Type.Partial(storedCompanyDetailsSchema), Type.Null()]),
  subscription: Type.Union([subscriptionSchema, Type.Null()]),
  invitation: Type.Union([subscriptionInvitationSchema, Type.Null()]),
  /** The end of a period already paid for by invoice. Nothing can be bought before it. */
  invoicedUntil: Type.Union([Type.String(), Type.Null()]),
  isActivating: Type.Boolean(),
  hasOpenCheckout: Type.Boolean(),
  availablePluginIds: Type.Array(subscriptionPluginSchema),
  enabledPluginIds: Type.Array(subscriptionPluginSchema),
  /** Enabled plugins that are switched off when the plan next starts or renews without them. */
  pluginIdsKeptOnlyByPlan: Type.Array(subscriptionPluginSchema),
  legalDocuments: Type.Array(legalDocumentSchema),
});

export const tenantSubscriptionSchema = Type.Union([
  Type.Composite([
    subscriptionBillingSchema,
    Type.Object({ activeUsersCount: Type.Integer({ minimum: 0 }) }),
  ]),
  Type.Null(),
]);

export const subscriptionSelectionSchema = Type.Object(
  {
    interval: subscriptionIntervalSchema,
    seats: Type.Integer({ minimum: 1 }),
    pluginIds: Type.Array(subscriptionPluginSchema, { uniqueItems: true }),
  },
  { additionalProperties: false },
);

export const subscriptionChangeSelectionSchema = Type.Composite(
  [
    subscriptionSelectionSchema,
    Type.Object({ pluginsStart: Type.Optional(Type.Enum(SUBSCRIPTION_PLUGIN_STARTS)) }),
  ],
  { additionalProperties: false },
);

export const startSubscriptionCheckoutSchema = Type.Object(
  {
    selection: subscriptionSelectionSchema,
    /** The offer being accepted; left out when the organization buys and pays at once. */
    invitationId: Type.Optional(Type.String({ format: "uuid" })),
    confirmation: Type.Object(
      {
        expectedGrossMinor: amountMinorSchema,
        acceptedDocuments: Type.Array(Type.String({ pattern: SHA_256_PATTERN }), { maxItems: 10 }),
        soleTrader: Type.Union([
          Type.Object(
            {
              requestsEarlyStart: Type.Literal(true),
              isProfessionalPurchase: Type.Boolean(),
            },
            { additionalProperties: false },
          ),
          Type.Null(),
        ]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export const subscriptionCheckoutSchema = Type.Object({
  orderId: Type.String({ format: "uuid" }),
  checkoutUrl: Type.String({ pattern: HTTPS_URL_PATTERN }),
});

export const subscriptionChangeQuoteSchema = Type.Object({
  currency: subscriptionCurrencySchema,
  vatBasisPoints: Type.Integer({ minimum: 0 }),
  now: Type.Union([
    Type.Object({
      /** Null before the first payment, when only the listed plugins start. */
      seats: Type.Union([Type.Integer(), Type.Null()]),
      pluginIds: Type.Array(subscriptionPluginSchema),
      platformMinor: amountMinorSchema,
      plugins: pluginAmountsSchema,
      totalMinor: amountMinorSchema,
      vatMinor: amountMinorSchema,
      grossMinor: amountMinorSchema,
    }),
    Type.Null(),
  ]),
  renewal: Type.Object({
    interval: subscriptionIntervalSchema,
    seats: Type.Integer(),
    pluginIds: Type.Array(subscriptionPluginSchema),
    startsAt: Type.String(),
    grossMinor: amountMinorSchema,
  }),
});

export const changeSubscriptionSchema = Type.Object(
  {
    selection: subscriptionChangeSelectionSchema,
    expectedNowGrossMinor: amountMinorSchema,
    expectedRenewalGrossMinor: amountMinorSchema,
  },
  { additionalProperties: false },
);

/** Without a payment page the change is already recorded. */
export const changedSubscriptionSchema = Type.Object({
  orderId: Type.Union([Type.String({ format: "uuid" }), Type.Null()]),
  checkoutUrl: Type.Union([Type.String({ pattern: HTTPS_URL_PATTERN }), Type.Null()]),
});

export const cancelSubscriptionSchema = Type.Object(
  { cancellation: subscriptionCancellationSchema },
  { additionalProperties: false },
);

/** What became of one order after its payment page. */
export const subscriptionOrderSchema = Type.Object({
  id: Type.String({ format: "uuid" }),
  kind: Type.Enum(SUBSCRIPTION_ORDER_KINDS),
  payment: Type.Enum(SUBSCRIPTION_ORDER_PAYMENTS),
  fulfillment: Type.Enum(SUBSCRIPTION_ORDER_FULFILLMENTS),
  charged: Type.Object({ currency: subscriptionCurrencySchema, grossMinor: amountMinorSchema }),
  firstChargeAt: Type.Union([Type.String(), Type.Null()]),
});

export const openPaymentPageSchema = Type.Object(
  { purpose: Type.Enum(SUBSCRIPTION_PAYMENT_PAGES) },
  { additionalProperties: false },
);

export const paymentPageSchema = Type.Object({ url: Type.String({ pattern: HTTPS_URL_PATTERN }) });

export type CompanyDetailsBody = Static<typeof companyDetailsSchema>;
export type SubscriptionBilling = Static<typeof subscriptionBillingSchema>;
export type TenantSubscriptionResponse = Static<typeof tenantSubscriptionSchema>;
export type SubscriptionSelectionBody = Static<typeof subscriptionSelectionSchema>;
export type SubscriptionChangeSelectionBody = Static<typeof subscriptionChangeSelectionSchema>;
export type SubscriptionQuoteResponse = Static<typeof subscriptionQuoteSchema>;
export type StartSubscriptionCheckoutBody = Static<typeof startSubscriptionCheckoutSchema>;
export type SubscriptionCheckoutResponse = Static<typeof subscriptionCheckoutSchema>;
export type SubscriptionChangeQuoteResponse = Static<typeof subscriptionChangeQuoteSchema>;
export type ChangeSubscriptionBody = Static<typeof changeSubscriptionSchema>;
export type ChangedSubscriptionResponse = Static<typeof changedSubscriptionSchema>;
export type CancelSubscriptionBody = Static<typeof cancelSubscriptionSchema>;
export type SubscriptionOrderResponse = Static<typeof subscriptionOrderSchema>;
export type OpenPaymentPageBody = Static<typeof openPaymentPageSchema>;
export type PaymentPageResponse = Static<typeof paymentPageSchema>;
