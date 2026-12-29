import { useTranslation } from "react-i18next";

import { useSubscriptionQuote } from "~/api/queries/admin/useSubscriptionQuote";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import Loader from "~/modules/common/Loader/Loader";

import { SettingsSection } from "../SettingsSection";

import { BILLING_NOTICE_TONES } from "./billing.constants";
import { BillingNotice } from "./BillingNotice";
import { SubscriptionOrder } from "./SubscriptionOrder";

import type { LegalDocument, SubscriptionSelection } from "./billing.types";

type SubscriptionSummaryProps = {
  selection: SubscriptionSelection;
  legalDocuments: LegalDocument[];
  canOrder: boolean;
  onChangePlan: () => void;
};

/** The current price of the chosen plan, ready to order. */
export function SubscriptionSummary({
  selection,
  legalDocuments,
  canOrder,
  onChangePlan,
}: SubscriptionSummaryProps) {
  const { t } = useTranslation();
  const { data: quote, error, isFetching } = useSubscriptionQuote(selection);

  const changePlanButton = (
    <Button type="button" variant="outline" onClick={onChangePlan}>
      {t("tenantSubscription.summary.changePlan")}
    </Button>
  );

  if (error) {
    return (
      <SettingsSection title={t("tenantSubscription.summary.title")} footer={changePlanButton}>
        <BillingNotice
          tone={BILLING_NOTICE_TONES.WARNING}
          title={t("tenantSubscription.summary.noPrice")}
          description={getTranslatedApiErrorMessage(
            error,
            t,
            t("tenantSubscription.errors.unavailable"),
          )}
        />
      </SettingsSection>
    );
  }

  if (!quote) return <Loader />;

  return (
    <SubscriptionOrder
      selection={selection}
      quote={quote}
      legalDocuments={legalDocuments}
      canOrder={canOrder}
      isRefreshingPrice={isFetching}
      secondaryAction={changePlanButton}
    />
  );
}
