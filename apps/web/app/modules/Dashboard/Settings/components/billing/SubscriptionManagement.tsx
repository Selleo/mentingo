import { useSearchParams } from "@remix-run/react";
import { SUBSCRIPTION_PLUGIN_STARTS } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { match, P } from "ts-pattern";

import {
  CHECKOUT_ORDER_QUERY_PARAM,
  CHECKOUT_QUERY_PARAM,
  SUBSCRIPTION_VIEWS,
} from "./billing.constants";
import { SubscriptionCancellation } from "./SubscriptionCancellation";
import { SubscriptionChangeSummary } from "./SubscriptionChangeSummary";
import { SubscriptionDetails } from "./SubscriptionDetails";
import { SubscriptionPlanForm } from "./SubscriptionPlanForm";

import type {
  PaidSubscription,
  SubscriptionChangeSelection,
  SubscriptionSelection,
  SubscriptionView,
  TenantSubscription,
} from "./billing.types";

type SubscriptionManagementProps = {
  subscription: PaidSubscription;
  tenantSubscription: TenantSubscription;
  isReadOnly: boolean;
};

/** A running subscription: its details, or one step of changing or cancelling it. */
export function SubscriptionManagement({
  subscription,
  tenantSubscription,
  isReadOnly,
}: SubscriptionManagementProps) {
  const { t } = useTranslation();
  const [, setSearchParams] = useSearchParams();
  const [view, setView] = useState<SubscriptionView>(SUBSCRIPTION_VIEWS.DETAILS);
  const [selection, setSelection] = useState<SubscriptionChangeSelection | null>(null);

  const { activeUsersCount, availablePluginIds, enabledPluginIds, pluginIdsKeptOnlyByPlan } =
    tenantSubscription;
  const { interval, seats, pluginIds, scheduledChange, cancellation } = subscription;
  const currentSelection = { interval, seats, pluginIds };

  const { firstChargeAt } = subscription;
  const hasWaitingPlugins = scheduledChange?.pluginIds.some(
    (pluginId) => !pluginIds.includes(pluginId),
  );

  const showDetails = () => {
    setSelection(null);
    setView(SUBSCRIPTION_VIEWS.DETAILS);
  };

  const showChange = (nextView: SubscriptionView) => {
    // The outcome of an earlier payment must not be mistaken for the outcome of this change.
    setSearchParams(
      (searchParams) => {
        searchParams.delete(CHECKOUT_QUERY_PARAM);
        searchParams.delete(CHECKOUT_ORDER_QUERY_PARAM);
        return searchParams;
      },
      { replace: true },
    );
    setView(nextView);
  };

  // There is nothing left to confirm once the subscription was cancelled somewhere else.
  const shownView =
    view === SUBSCRIPTION_VIEWS.CANCELLATION && !cancellation ? SUBSCRIPTION_VIEWS.DETAILS : view;

  return match({ view: shownView, cancellation })
    .with({ view: SUBSCRIPTION_VIEWS.DETAILS }, () => (
      <SubscriptionDetails
        subscription={subscription}
        pluginIdsKeptOnlyByPlan={pluginIdsKeptOnlyByPlan}
        canManage={subscription.canBeChanged && !isReadOnly}
        onChangePlan={() => showChange(SUBSCRIPTION_VIEWS.CHANGE)}
        onWithdrawChange={() => {
          setSelection(currentSelection);
          showChange(SUBSCRIPTION_VIEWS.CHANGE_SUMMARY);
        }}
        onCancelSubscription={() => showChange(SUBSCRIPTION_VIEWS.CANCELLATION)}
      />
    ))
    .with({ view: SUBSCRIPTION_VIEWS.CHANGE }, () => (
      <SubscriptionPlanForm
        title={t("tenantSubscription.change.title")}
        description={t(
          subscription.firstChargeAt
            ? "tenantSubscription.change.descriptionBeforeFirstPayment"
            : "tenantSubscription.change.description",
        )}
        // Up to 10% more users than seats are allowed, so keeping the current seats is always possible.
        minimumSeats={Math.min(seats, Math.max(1, activeUsersCount))}
        activeUsersCount={activeUsersCount}
        availablePluginIds={[...new Set([...availablePluginIds, ...pluginIds])]}
        enabledPluginIds={enabledPluginIds}
        pluginIdsKeptOnlyByPlan={pluginIdsKeptOnlyByPlan}
        planStartsAt={subscription.currentPeriodEndsAt}
        paidPluginIds={firstChargeAt ? [] : pluginIds}
        defaultPluginsStart={
          firstChargeAt || hasWaitingPlugins
            ? SUBSCRIPTION_PLUGIN_STARTS.NEXT_PAYMENT
            : SUBSCRIPTION_PLUGIN_STARTS.NOW
        }
        previousSelection={selection ?? toSelection(scheduledChange) ?? currentSelection}
        onCancel={showDetails}
        onSelectPlan={(nextSelection) => {
          setSelection(nextSelection);
          setView(SUBSCRIPTION_VIEWS.CHANGE_SUMMARY);
        }}
      />
    ))
    .with({ view: SUBSCRIPTION_VIEWS.CHANGE_SUMMARY }, () => (
      <SubscriptionChangeSummary
        selection={selection ?? currentSelection}
        onChangePlan={() => setView(SUBSCRIPTION_VIEWS.CHANGE)}
        onChanged={showDetails}
      />
    ))
    .with({ view: SUBSCRIPTION_VIEWS.CANCELLATION, cancellation: P.nonNullable }, (confirming) => (
      <SubscriptionCancellation cancellation={confirming.cancellation} onClose={showDetails} />
    ))
    .otherwise(() => null);
}

const toSelection = (
  scheduledChange: PaidSubscription["scheduledChange"],
): SubscriptionSelection | null =>
  scheduledChange && {
    interval: scheduledChange.interval,
    seats: scheduledChange.seats,
    pluginIds: scheduledChange.pluginIds,
  };
