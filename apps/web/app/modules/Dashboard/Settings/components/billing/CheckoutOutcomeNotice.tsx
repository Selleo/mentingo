import { useTranslation } from "react-i18next";
import { match, P } from "ts-pattern";

import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import { BILLING_DATE_PATTERN, BILLING_NOTICE_TONES, CHECKOUT_OUTCOMES } from "./billing.constants";
import { BillingNotice } from "./BillingNotice";

type CheckoutOutcomeNoticeProps = {
  checkoutOutcome: string | null;
  isActivating: boolean;
  isPaid: boolean;
  /** Set after accepting an offer that is charged later. */
  firstChargeAt: string | null;
};

/** Returning from the payment page proves nothing, so success is shown only once the payment is confirmed. */
export function CheckoutOutcomeNotice({
  checkoutOutcome,
  isActivating,
  isPaid,
  firstChargeAt,
}: CheckoutOutcomeNoticeProps) {
  const { t, i18n } = useTranslation();

  const notice = match({ checkoutOutcome, isActivating, isPaid, firstChargeAt })
    .with(
      { checkoutOutcome: CHECKOUT_OUTCOMES.RETURNED, isPaid: true, firstChargeAt: P.string },
      () => ({ tone: BILLING_NOTICE_TONES.SUCCESS, key: "accepted" }),
    )
    .with({ firstChargeAt: P.string, isActivating: true }, () => null)
    .with({ isActivating: true }, () => ({
      tone: BILLING_NOTICE_TONES.INFO,
      key: "activating",
    }))
    .with({ checkoutOutcome: CHECKOUT_OUTCOMES.RETURNED, isPaid: true }, () => ({
      tone: BILLING_NOTICE_TONES.SUCCESS,
      key: "active",
    }))
    .with({ checkoutOutcome: CHECKOUT_OUTCOMES.RETURNED }, () => ({
      tone: BILLING_NOTICE_TONES.INFO,
      key: "confirming",
    }))
    .with({ checkoutOutcome: CHECKOUT_OUTCOMES.CANCELLED, isPaid: false }, () => ({
      tone: BILLING_NOTICE_TONES.WARNING,
      key: "cancelled",
    }))
    .with(P._, () => null)
    .exhaustive();

  if (!notice) return null;

  return (
    <BillingNotice
      tone={notice.tone}
      title={t(`tenantSubscription.checkout.${notice.key}.title`)}
      description={t(`tenantSubscription.checkout.${notice.key}.description`, {
        date:
          firstChargeAt && formatLocalizedDate(i18n.language, firstChargeAt, BILLING_DATE_PATTERN),
      })}
      testId={SETTINGS_PAGE_HANDLES.BILLING_CHECKOUT_NOTICE}
    />
  );
}
