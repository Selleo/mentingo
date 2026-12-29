import type { BILLING_NOTICE_TONES, SUBSCRIPTION_VIEWS } from "./billing.constants";
import type {
  GetSubscriptionChangeQuoteBody,
  GetSubscriptionChangeQuoteResponse,
  GetSubscriptionQuoteBody,
  GetSubscriptionQuoteResponse,
  GetTenantSubscriptionResponse,
} from "~/api/generated-api";

export type TenantSubscription = NonNullable<GetTenantSubscriptionResponse["data"]>;
export type PaidSubscription = NonNullable<TenantSubscription["subscription"]>;
export type SubscriptionInvitation = NonNullable<TenantSubscription["invitation"]>;
export type LegalDocument = TenantSubscription["legalDocuments"][number];
export type SubscriptionSelection = GetSubscriptionQuoteBody;
export type SubscriptionChangeSelection = GetSubscriptionChangeQuoteBody;
export type SubscriptionPluginId = SubscriptionSelection["pluginIds"][number];
export type SubscriptionQuote = GetSubscriptionQuoteResponse["data"];
export type SubscriptionChangeQuote = GetSubscriptionChangeQuoteResponse["data"];
export type BillingNoticeTone = (typeof BILLING_NOTICE_TONES)[keyof typeof BILLING_NOTICE_TONES];
export type SubscriptionView = (typeof SUBSCRIPTION_VIEWS)[keyof typeof SUBSCRIPTION_VIEWS];
