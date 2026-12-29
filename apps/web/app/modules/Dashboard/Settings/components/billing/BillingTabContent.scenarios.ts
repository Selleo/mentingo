import {
  SUBSCRIPTION_CURRENCIES,
  SUBSCRIPTION_INTERVALS,
  SUBSCRIPTION_LEGAL_DOCUMENTS,
  SUBSCRIPTION_PLUGINS,
  SUBSCRIPTION_STATUSES,
} from "@repo/shared";

import type {
  PaidSubscription,
  SubscriptionChangeQuote,
  SubscriptionInvitation,
  SubscriptionSelection,
  TenantSubscription,
} from "./billing.types";
import type { GetSubscriptionQuoteResponse } from "~/api/generated-api";

const PERIOD_ENDS_AT = "2027-02-10T10:00:00.000Z";

export const PLAN: SubscriptionSelection = {
  interval: SUBSCRIPTION_INTERVALS.MONTHLY,
  seats: 60,
  pluginIds: [SUBSCRIPTION_PLUGINS.COMPETENCIES],
};

export const ACTIVE_SUBSCRIPTION: PaidSubscription = {
  ...PLAN,
  status: SUBSCRIPTION_STATUSES.ACTIVE,
  currentPeriodEndsAt: PERIOD_ENDS_AT,
  renewalPrice: { currency: SUBSCRIPTION_CURRENCIES.PLN, grossMinor: 121_094 },
  accessEndsAt: null,
  scheduledChange: null,
  canBeChanged: true,
  firstChargeAt: null,
  isFree: false,
};

export const CANCELLED_SUBSCRIPTION: PaidSubscription = {
  ...ACTIVE_SUBSCRIPTION,
  status: SUBSCRIPTION_STATUSES.CANCELLING,
  accessEndsAt: PERIOD_ENDS_AT,
};

export const OVERDUE_SUBSCRIPTION: PaidSubscription = {
  ...ACTIVE_SUBSCRIPTION,
  status: SUBSCRIPTION_STATUSES.PAST_DUE,
  accessEndsAt: "2027-02-25T00:00:00.000Z",
};

export const REDUCED_SUBSCRIPTION: PaidSubscription = {
  ...ACTIVE_SUBSCRIPTION,
  scheduledChange: { ...PLAN, seats: 50, effectiveAt: PERIOD_ENDS_AT },
};

const TERMS_HASH = "a".repeat(64);

const APPROVED_COMPANY = {
  companyName: "Example sp. z o.o.",
  countryCode: "PL",
  address: "ul. Prosta 1, 00-001 Warszawa",
  taxId: "5260250274",
  billingEmail: "billing@example.test",
  language: "en",
  isApproved: true,
};

export const COMPANY_AWAITING_APPROVAL = { ...APPROVED_COMPANY, isApproved: false };

/** An approved company with 45 active users that has not bought anything yet. */
export const APPROVED_ORGANIZATION: TenantSubscription = {
  account: APPROVED_COMPANY,
  suggestedAccount: null,
  subscription: null,
  invitation: null,
  isActivating: false,
  hasOpenCheckout: false,
  availablePluginIds: [SUBSCRIPTION_PLUGINS.COMPETENCIES, SUBSCRIPTION_PLUGINS.CONTENT_MARKETPLACE],
  enabledPluginIds: [SUBSCRIPTION_PLUGINS.CONTENT_MARKETPLACE],
  pluginIdsKeptOnlyByPlan: [SUBSCRIPTION_PLUGINS.CONTENT_MARKETPLACE],
  legalDocuments: [
    {
      kind: SUBSCRIPTION_LEGAL_DOCUMENTS.TERMS,
      version: "2027-01",
      language: "en",
      url: "https://documents.example.test/terms.pdf",
      sha256: TERMS_HASH,
    },
  ],
  activeUsersCount: 45,
};

export const ACCEPTED_DOCUMENTS = [TERMS_HASH];

export const PURCHASE_QUOTE: GetSubscriptionQuoteResponse["data"] = {
  currency: SUBSCRIPTION_CURRENCIES.PLN,
  platformMinor: 720_000,
  plugins: [],
  totalMinor: 720_000,
  vatBasisPoints: 2_300,
  vatMinor: 165_600,
  grossMinor: 885_600,
  renewsAt: "2028-01-10T10:00:00.000Z",
};

export const INVITATION: SubscriptionInvitation = {
  ...PLAN,
  id: "0b7d1c1e-55b5-4f0c-8d6c-5f7e6f0f8a10",
  firstChargeAt: PERIOD_ENDS_AT,
  quote: PURCHASE_QUOTE,
};

/** An accepted offer that has not been charged yet. */
export const WAITING_SUBSCRIPTION: PaidSubscription = {
  ...ACTIVE_SUBSCRIPTION,
  firstChargeAt: PERIOD_ENDS_AT,
};

export const FREE_SUBSCRIPTION: PaidSubscription = {
  ...ACTIVE_SUBSCRIPTION,
  isFree: true,
  renewalPrice: null,
  canBeChanged: false,
};

export const ADDITION_QUOTE: SubscriptionChangeQuote = {
  currency: SUBSCRIPTION_CURRENCIES.PLN,
  vatBasisPoints: 2_300,
  now: {
    ...PLAN,
    seats: 80,
    platformMinor: 9_193,
    plugins: [{ pluginId: SUBSCRIPTION_PLUGINS.COMPETENCIES, amountMinor: 919 }],
    totalMinor: 10_112,
    vatMinor: 2_325,
    grossMinor: 12_437,
  },
  renewal: { ...PLAN, seats: 80, startsAt: PERIOD_ENDS_AT, grossMinor: 146_801 },
};

export const REDUCTION_QUOTE: SubscriptionChangeQuote = {
  ...ADDITION_QUOTE,
  now: null,
  renewal: { ...PLAN, seats: 50, startsAt: PERIOD_ENDS_AT, grossMinor: 108_240 },
};

/** What the notice says after coming back from the payment page. */
export const RETURNS_FROM_PAYMENT = [
  {
    description: "a purchase is not confirmed yet",
    state: {},
    title: "Confirming your payment",
  },
  {
    description: "a change of a running subscription is not confirmed yet",
    state: { subscription: ACTIVE_SUBSCRIPTION, hasOpenCheckout: true },
    title: "Confirming your payment",
  },
  {
    description: "the payment is confirmed but not applied yet",
    state: { subscription: ACTIVE_SUBSCRIPTION, isActivating: true },
    title: "Payment received, activating",
  },
  {
    description: "everything is ready",
    state: { subscription: ACTIVE_SUBSCRIPTION },
    title: "Your subscription is active",
  },
  {
    description: "an accepted offer is charged later",
    state: { subscription: WAITING_SUBSCRIPTION, isActivating: true },
    title: "Nothing has been charged. The first payment is taken on 10 Feb 2027.",
  },
  {
    description: "a free organization's accepted offer is not confirmed yet",
    state: { subscription: FREE_SUBSCRIPTION, invitation: INVITATION, hasOpenCheckout: true },
    title: "Confirming your payment",
  },
];

export const READ_ONLY_SUBSCRIPTIONS = [
  { description: "active", subscription: ACTIVE_SUBSCRIPTION },
  { description: "cancelled", subscription: CANCELLED_SUBSCRIPTION },
  { description: "overdue", subscription: OVERDUE_SUBSCRIPTION },
];
