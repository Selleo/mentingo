import { useState } from "react";
import { useTranslation } from "react-i18next";

import { SubscriptionPlanForm } from "./SubscriptionPlanForm";
import { SubscriptionSummary } from "./SubscriptionSummary";

import type { SubscriptionSelection, TenantSubscription } from "./billing.types";

type SubscriptionPurchaseProps = {
  tenantSubscription: TenantSubscription;
  isReadOnly: boolean;
};

/** Choosing a plan first and confirming its exact price second. */
export function SubscriptionPurchase({
  tenantSubscription,
  isReadOnly,
}: SubscriptionPurchaseProps) {
  const { t } = useTranslation();
  const [selection, setSelection] = useState<SubscriptionSelection | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  if (selection && isConfirming) {
    return (
      <SubscriptionSummary
        selection={selection}
        legalDocuments={tenantSubscription.legalDocuments}
        canOrder={Boolean(tenantSubscription.account?.isApproved) && !isReadOnly}
        onChangePlan={() => setIsConfirming(false)}
      />
    );
  }

  return (
    <SubscriptionPlanForm
      title={t("tenantSubscription.plan.title")}
      description={t("tenantSubscription.plan.description")}
      minimumSeats={Math.max(1, tenantSubscription.activeUsersCount)}
      activeUsersCount={tenantSubscription.activeUsersCount}
      availablePluginIds={tenantSubscription.availablePluginIds}
      enabledPluginIds={tenantSubscription.enabledPluginIds}
      pluginIdsKeptOnlyByPlan={tenantSubscription.pluginIdsKeptOnlyByPlan}
      planStartsAt={null}
      previousSelection={selection}
      onSelectPlan={(nextSelection) => {
        setSelection(nextSelection);
        setIsConfirming(true);
      }}
    />
  );
}
