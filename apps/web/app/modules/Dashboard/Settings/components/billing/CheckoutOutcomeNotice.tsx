import {
  SUBSCRIPTION_ORDER_FULFILLMENTS,
  SUBSCRIPTION_ORDER_KINDS,
  SUBSCRIPTION_ORDER_PAYMENTS,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { match, P } from "ts-pattern";

import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import { BILLING_DATE_PATTERN, BILLING_NOTICE_TONES, CHECKOUT_OUTCOMES } from "./billing.constants";
import { BillingNotice } from "./BillingNotice";

import type { SubscriptionOrder } from "./billing.types";

type CheckoutOutcomeNoticeProps = {
  checkoutOutcome: string | null;
  /** The order of that payment page; undefined while nothing is known about it. */
  order: SubscriptionOrder | undefined;
  /** Something that was paid for earlier is still being applied. */
  isActivating: boolean;
};

const { PAID, SCHEDULED, FAILED, EXPIRED } = SUBSCRIPTION_ORDER_PAYMENTS;
const { PENDING, UNDER_REVIEW, SETTLED } = SUBSCRIPTION_ORDER_FULFILLMENTS;
const { INFO, SUCCESS, WARNING } = BILLING_NOTICE_TONES;

/** Returning from the payment page proves nothing, so success is shown only for an order that is paid and applied. */
export function CheckoutOutcomeNotice({
  checkoutOutcome,
  order,
  isActivating,
}: CheckoutOutcomeNoticeProps) {
  const { t, i18n } = useTranslation();

  const notice = match({ checkoutOutcome, order, isActivating })
    .with({ checkoutOutcome: P.string, order: { fulfillment: UNDER_REVIEW } }, () => ({
      tone: WARNING,
      key: "underReview",
    }))
    .with({ checkoutOutcome: P.string, order: { fulfillment: SETTLED } }, () => ({
      tone: INFO,
      key: "settled",
    }))
    .with({ checkoutOutcome: P.string, order: { payment: SCHEDULED } }, () => ({
      tone: SUCCESS,
      key: "accepted",
    }))
    .with({ checkoutOutcome: P.string, order: { payment: PAID, fulfillment: PENDING } }, () => ({
      tone: INFO,
      key: "activating",
    }))
    .with(
      {
        checkoutOutcome: P.string,
        order: { payment: PAID, kind: SUBSCRIPTION_ORDER_KINDS.CHANGE },
      },
      () => ({ tone: SUCCESS, key: "changed" }),
    )
    .with({ checkoutOutcome: P.string, order: { payment: PAID } }, () => ({
      tone: SUCCESS,
      key: "active",
    }))
    .with({ checkoutOutcome: CHECKOUT_OUTCOMES.CANCELLED }, () => ({
      tone: WARNING,
      key: "cancelled",
    }))
    .with(
      { checkoutOutcome: CHECKOUT_OUTCOMES.RETURNED, order: { payment: P.union(FAILED, EXPIRED) } },
      () => ({ tone: WARNING, key: "failed" }),
    )
    .with({ checkoutOutcome: CHECKOUT_OUTCOMES.RETURNED }, () => ({
      tone: INFO,
      key: "confirming",
    }))
    .with({ isActivating: true }, () => ({ tone: INFO, key: "activating" }))
    .otherwise(() => null);

  if (!notice) return null;

  return (
    <BillingNotice
      tone={notice.tone}
      title={t(`tenantSubscription.checkout.${notice.key}.title`)}
      description={t(`tenantSubscription.checkout.${notice.key}.description`, {
        date:
          order?.firstChargeAt &&
          formatLocalizedDate(i18n.language, order.firstChargeAt, BILLING_DATE_PATTERN),
      })}
      testId={SETTINGS_PAGE_HANDLES.BILLING_CHECKOUT_NOTICE}
    />
  );
}
