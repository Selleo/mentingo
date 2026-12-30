import { SUBSCRIPTION_ORDER_PAYMENTS, SUBSCRIPTION_STATUSES } from "@repo/shared";

import type { PaidSubscription, SubscriptionOrder, TenantSubscription } from "./billing.types";

const MINOR_UNITS_PER_WHOLE = 100;
const BASIS_POINTS_PER_WHOLE = 10_000;

/** Always shows cents, so an amount reads the same here, on the payment page and on the invoice. */
export const formatBillingAmount = (amountMinor: number, currency: string, language: string) =>
  new Intl.NumberFormat(language, { style: "currency", currency }).format(
    amountMinor / MINOR_UNITS_PER_WHOLE,
  );

export const formatVatRate = (vatBasisPoints: number, language: string) =>
  new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 2 }).format(
    vatBasisPoints / BASIS_POINTS_PER_WHOLE,
  );

/** Undefined once the subscription has ended, because the organization can then buy again. */
export const findRunningSubscription = ({
  subscription,
}: TenantSubscription): PaidSubscription | undefined =>
  subscription && subscription.status !== SUBSCRIPTION_STATUSES.ENDED ? subscription : undefined;

/** False as well while nothing is known about the order. */
export const isOrderUnpaid = (order: SubscriptionOrder | undefined) =>
  order?.payment === SUBSCRIPTION_ORDER_PAYMENTS.FAILED ||
  order?.payment === SUBSCRIPTION_ORDER_PAYMENTS.EXPIRED;
