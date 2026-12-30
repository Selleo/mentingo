import {
  SUBSCRIPTION_CANCELLATION_EFFECTS,
  SUBSCRIPTION_CURRENCIES,
  SUBSCRIPTION_INTERVALS,
  SUBSCRIPTION_LEGAL_DOCUMENTS,
  SUBSCRIPTION_PLUGINS,
  SUBSCRIPTION_STATUSES,
} from "@repo/shared";
import { Factory } from "fishery";

import type { SubscriptionBilling } from "src/tenant-subscription/schemas/tenant-subscription.schema";

/** What Mission Control answers about an approved company with an active monthly subscription. */
export const subscriptionBillingFactory = Factory.define<SubscriptionBilling>(() => ({
  account: {
    companyName: "Example sp. z o.o.",
    countryCode: "PL",
    address: "ul. Prosta 1, 00-001 Warszawa",
    taxId: "5260250274",
    billingEmail: "billing@example.test",
    language: "pl",
    isApproved: true,
  },
  suggestedAccount: null,
  subscription: {
    status: SUBSCRIPTION_STATUSES.ACTIVE,
    interval: SUBSCRIPTION_INTERVALS.MONTHLY,
    seats: 60,
    pluginIds: [SUBSCRIPTION_PLUGINS.COMPETENCIES],
    currentPeriodEndsAt: "2027-02-10T10:00:00.000Z",
    renewalPrice: { currency: SUBSCRIPTION_CURRENCIES.PLN, grossMinor: 121_094 },
    accessEndsAt: null,
    scheduledChange: null,
    canBeChanged: true,
    firstChargeAt: null,
    isFree: false,
    cancellation: {
      subscriptionId: "0b7d1c1e-55b5-4f0c-8d6c-5f7e6f0f8a20",
      effect: SUBSCRIPTION_CANCELLATION_EFFECTS.AT_PERIOD_END,
      currentPeriodEndsAt: "2027-02-10T10:00:00.000Z",
    },
  },
  invitation: null,
  invoicedUntil: null,
  isActivating: false,
  hasOpenCheckout: false,
  availablePluginIds: Object.values(SUBSCRIPTION_PLUGINS),
  enabledPluginIds: [SUBSCRIPTION_PLUGINS.COMPETENCIES],
  pluginIdsKeptOnlyByPlan: [SUBSCRIPTION_PLUGINS.COMPETENCIES],
  legalDocuments: [
    {
      kind: SUBSCRIPTION_LEGAL_DOCUMENTS.TERMS,
      version: "2027-01",
      language: "pl",
      url: "https://documents.example.test/terms.pdf",
      sha256: "a".repeat(64),
    },
  ],
}));
