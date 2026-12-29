import { useSearchParams } from "@remix-run/react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { useTenantSubscription } from "~/api/queries/admin/useTenantSubscription";
import Loader from "~/modules/common/Loader/Loader";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import { BILLING_NOTICE_TONES, CHECKOUT_OUTCOMES, CHECKOUT_QUERY_PARAM } from "./billing.constants";
import { findRunningSubscription } from "./billing.utils";
import { BillingNotice } from "./BillingNotice";
import { CheckoutOutcomeNotice } from "./CheckoutOutcomeNotice";
import { CompanyDetailsForm } from "./CompanyDetailsForm";
import { SubscriptionManagement } from "./SubscriptionManagement";
import { SubscriptionOrder } from "./SubscriptionOrder";
import { SubscriptionPurchase } from "./SubscriptionPurchase";

/** Shows what the organization pays for, or lets it buy a subscription once its company is approved. */
export function BillingTabContent() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { data: currentUser } = useCurrentUser();

  const checkoutOutcome = searchParams.get(CHECKOUT_QUERY_PARAM);
  const hasReturnedFromPayment = checkoutOutcome === CHECKOUT_OUTCOMES.RETURNED;

  const { data: tenantSubscription, isLoading } = useTenantSubscription({
    isPaymentExpected: hasReturnedFromPayment,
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

  const { account, legalDocuments, invitation } = tenantSubscription;
  const isReadOnly = Boolean(currentUser?.isSupportMode);
  const runningSubscription = findRunningSubscription(tenantSubscription);
  // Offering the purchase again before the payment is confirmed would invite paying twice.
  const openInvitation = hasReturnedFromPayment ? null : invitation;
  const canChoosePlan =
    Boolean(account) && !runningSubscription && !hasReturnedFromPayment && !openInvitation;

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
        isActivating={tenantSubscription.isActivating}
        // A change is paid while the subscription already runs, so its open payment counts as well.
        isPaid={Boolean(runningSubscription) && !tenantSubscription.hasOpenCheckout}
        firstChargeAt={runningSubscription?.firstChargeAt ?? null}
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
