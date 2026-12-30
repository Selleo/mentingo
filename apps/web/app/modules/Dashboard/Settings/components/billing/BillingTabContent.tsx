import { useSearchParams } from "@remix-run/react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { useSubscriptionOrder } from "~/api/queries/admin/useSubscriptionOrder";
import { useTenantSubscription } from "~/api/queries/admin/useTenantSubscription";
import Loader from "~/modules/common/Loader/Loader";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import {
  BILLING_DATE_PATTERN,
  BILLING_NOTICE_TONES,
  CHECKOUT_ORDER_QUERY_PARAM,
  CHECKOUT_OUTCOMES,
  CHECKOUT_QUERY_PARAM,
} from "./billing.constants";
import { findRunningSubscription, isOrderUnpaid } from "./billing.utils";
import { BillingNotice } from "./BillingNotice";
import { CheckoutOutcomeNotice } from "./CheckoutOutcomeNotice";
import { CompanyDetailsForm } from "./CompanyDetailsForm";
import { SubscriptionManagement } from "./SubscriptionManagement";
import { SubscriptionOrder } from "./SubscriptionOrder";
import { SubscriptionPurchase } from "./SubscriptionPurchase";

/** Shows what the organization pays for, or lets it buy a subscription once its company is approved. */
export function BillingTabContent() {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const { data: currentUser } = useCurrentUser();

  const checkoutOutcome = searchParams.get(CHECKOUT_QUERY_PARAM);
  const hasReturnedFromPayment = checkoutOutcome === CHECKOUT_OUTCOMES.RETURNED;

  const { data: tenantSubscription, isLoading } = useTenantSubscription();
  const { data: order } = useSubscriptionOrder({
    orderId: checkoutOutcome && searchParams.get(CHECKOUT_ORDER_QUERY_PARAM),
    isOutcomeExpected: hasReturnedFromPayment,
  });

  if (isLoading) return <Loader />;

  if (!tenantSubscription) {
    return (
      <BillingNotice
        tone={BILLING_NOTICE_TONES.WARNING}
        title={t("tenantSubscription.unavailable.title")}
        description={t("tenantSubscription.errors.unavailable")}
      />
    );
  }

  const { account, legalDocuments, invitation, invoicedUntil } = tenantSubscription;
  const isReadOnly = Boolean(currentUser?.isSupportMode);
  const runningSubscription = findRunningSubscription(tenantSubscription);
  // Offering the purchase again before this payment is known to have failed would invite paying twice.
  const mayHavePaid = hasReturnedFromPayment && !isOrderUnpaid(order);
  const openInvitation = mayHavePaid ? null : invitation;
  const canBuy = Boolean(account) && !runningSubscription && !mayHavePaid && !openInvitation;
  const canChoosePlan = canBuy && !invoicedUntil;

  return (
    <>
      {isReadOnly && (
        <BillingNotice
          tone={BILLING_NOTICE_TONES.INFO}
          title={t("tenantSubscription.supportMode.title")}
          description={t("tenantSubscription.errors.supportModeBlocked")}
        />
      )}

      <CheckoutOutcomeNotice
        checkoutOutcome={checkoutOutcome}
        order={order}
        // Before the first payment nothing was paid for that could be activated.
        isActivating={tenantSubscription.isActivating && !runningSubscription?.firstChargeAt}
      />

      {runningSubscription && (
        <SubscriptionManagement
          subscription={runningSubscription}
          tenantSubscription={tenantSubscription}
          isReadOnly={isReadOnly}
        />
      )}

      {account && !account.isApproved && !runningSubscription && (
        <BillingNotice
          tone={BILLING_NOTICE_TONES.INFO}
          title={t("tenantSubscription.approval.title")}
          description={t("tenantSubscription.approval.description")}
          testId={SETTINGS_PAGE_HANDLES.BILLING_APPROVAL_PENDING}
        />
      )}

      {openInvitation && legalDocuments.length > 0 && (
        <SubscriptionOrder
          key={openInvitation.id}
          selection={{
            interval: openInvitation.interval,
            seats: openInvitation.seats,
            pluginIds: openInvitation.pluginIds,
          }}
          quote={openInvitation.quote}
          invitation={openInvitation}
          legalDocuments={legalDocuments}
          canOrder={Boolean(account?.isApproved) && !isReadOnly}
        />
      )}

      {canBuy && invoicedUntil && (
        <BillingNotice
          tone={BILLING_NOTICE_TONES.INFO}
          title={t("tenantSubscription.invoicedPeriod.title")}
          description={t("tenantSubscription.invoicedPeriod.description", {
            date: formatLocalizedDate(i18n.language, invoicedUntil, BILLING_DATE_PATTERN),
          })}
        />
      )}

      {canChoosePlan && legalDocuments.length === 0 && (
        <BillingNotice
          tone={BILLING_NOTICE_TONES.WARNING}
          title={t("tenantSubscription.unavailable.title")}
          description={t("tenantSubscription.errors.purchasesUnavailable")}
        />
      )}

      {canChoosePlan && legalDocuments.length > 0 && (
        <SubscriptionPurchase tenantSubscription={tenantSubscription} isReadOnly={isReadOnly} />
      )}

      <CompanyDetailsForm tenantSubscription={tenantSubscription} isReadOnly={isReadOnly} />
    </>
  );
}
