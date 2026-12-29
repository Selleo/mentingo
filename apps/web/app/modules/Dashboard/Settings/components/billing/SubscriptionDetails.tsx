import { SUBSCRIPTION_PAYMENT_PAGES, SUBSCRIPTION_STATUSES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useOpenPaymentPage } from "~/api/mutations/admin/useOpenPaymentPage";
import { useResumeSubscription } from "~/api/mutations/admin/useResumeSubscription";
import { Button } from "~/components/ui/button";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import {
  BILLING_DATE_PATTERN,
  BILLING_MOMENT_PATTERN,
  BILLING_NOTICE_TONES,
} from "./billing.constants";
import { formatBillingAmount } from "./billing.utils";
import { BillingNotice } from "./BillingNotice";
import { SubscriptionOverview } from "./SubscriptionOverview";

import type { PaidSubscription, SubscriptionPluginId } from "./billing.types";

type SubscriptionDetailsProps = {
  subscription: PaidSubscription;
  pluginIdsKeptOnlyByPlan: SubscriptionPluginId[];
  canManage: boolean;
  onChangePlan: () => void;
  onWithdrawChange: () => void;
  onCancelSubscription: () => void;
};

export function SubscriptionDetails({
  subscription,
  pluginIdsKeptOnlyByPlan,
  canManage,
  onChangePlan,
  onWithdrawChange,
  onCancelSubscription,
}: SubscriptionDetailsProps) {
  const { t, i18n } = useTranslation();
  const { mutate: openPaymentPage, isPending: isOpeningPaymentPage } = useOpenPaymentPage();
  const { mutate: resumeSubscription, isPending: isResuming } = useResumeSubscription();

  const {
    status,
    interval,
    seats,
    pluginIds,
    currentPeriodEndsAt,
    renewalPrice,
    accessEndsAt,
    scheduledChange,
    firstChargeAt,
    isFree,
  } = subscription;

  const isActive = status === SUBSCRIPTION_STATUSES.ACTIVE;
  const isCancelling = status === SUBSCRIPTION_STATUSES.CANCELLING;
  const isOverdue = status === SUBSCRIPTION_STATUSES.PAST_DUE;

  const listPlugins = (listedPluginIds: PaidSubscription["pluginIds"]) =>
    listedPluginIds.map((pluginId) => t(`tenantSubscription.plugins.${pluginId}`)).join(", ") ||
    t("tenantSubscription.details.noPlugins");

  const plannedPluginIds = scheduledChange?.pluginIds ?? pluginIds;
  const endingPluginIds = pluginIdsKeptOnlyByPlan.filter(
    (pluginId) => !plannedPluginIds.includes(pluginId),
  );

  const accessEnd = formatLocalizedDate(
    i18n.language,
    accessEndsAt ?? currentPeriodEndsAt,
    BILLING_MOMENT_PATTERN,
  );

  const facts = [
    { label: t("tenantSubscription.plan.seats"), value: seats },
    { label: t("tenantSubscription.plan.plugins"), value: listPlugins(pluginIds) },
    {
      label: t("tenantSubscription.plan.interval"),
      value: isFree
        ? t("tenantSubscription.details.free")
        : t(`tenantSubscription.intervals.${interval}`),
    },
    ...(isCancelling ? [{ label: t("tenantSubscription.details.endsOn"), value: accessEnd }] : []),
    ...(isActive && !isFree
      ? [
          {
            label: t(
              firstChargeAt
                ? "tenantSubscription.details.firstPaymentOn"
                : "tenantSubscription.details.renewsOn",
            ),
            value: formatLocalizedDate(i18n.language, currentPeriodEndsAt, BILLING_DATE_PATTERN),
          },
        ]
      : []),
  ];

  const nextPayment =
    renewalPrice && isActive
      ? {
          label: t(
            firstChargeAt
              ? "tenantSubscription.details.firstPaymentAmount"
              : "tenantSubscription.details.renewalPrice",
          ),
          amount: t("tenantSubscription.change.withVat", {
            amount: formatBillingAmount(
              renewalPrice.grossMinor,
              renewalPrice.currency,
              i18n.language,
            ),
          }),
        }
      : undefined;

  const actions = (
    <>
      {!isCancelling && (
        <Button
          type="button"
          variant="ghost"
          onClick={onCancelSubscription}
          data-testid={SETTINGS_PAGE_HANDLES.BILLING_CANCEL}
        >
          {t("tenantSubscription.details.cancel")}
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        onClick={() => openPaymentPage(SUBSCRIPTION_PAYMENT_PAGES.CHANGE_PAYMENT_METHOD)}
        disabled={isOpeningPaymentPage}
        data-testid={SETTINGS_PAGE_HANDLES.BILLING_CHANGE_CARD}
      >
        {t("tenantSubscription.details.changeCard")}
      </Button>
      {isActive && (
        <Button
          type="button"
          onClick={onChangePlan}
          data-testid={SETTINGS_PAGE_HANDLES.BILLING_CHANGE_PLAN}
        >
          {t("tenantSubscription.details.changePlan")}
        </Button>
      )}
      {isCancelling && (
        <Button
          type="button"
          onClick={() => resumeSubscription()}
          disabled={isResuming}
          data-testid={SETTINGS_PAGE_HANDLES.BILLING_RESUME}
        >
          {t("tenantSubscription.details.resume")}
        </Button>
      )}
    </>
  );

  return (
    <SettingsSection
      title={t("tenantSubscription.details.title")}
      description={
        subscription.canBeChanged
          ? t("tenantSubscription.details.description")
          : t("tenantSubscription.errors.changesUnavailable")
      }
      contentClassName="flex flex-col gap-mds-16"
      data-testid={SETTINGS_PAGE_HANDLES.BILLING_SUBSCRIPTION}
      footer={canManage && actions}
    >
      {isOverdue && (
        <BillingNotice
          tone={BILLING_NOTICE_TONES.WARNING}
          title={t("tenantSubscription.pastDue.title")}
          description={
            accessEndsAt
              ? t("tenantSubscription.pastDue.description", { date: accessEnd })
              : t("tenantSubscription.pastDue.descriptionWithoutDate")
          }
        >
          {canManage && (
            <Button
              type="button"
              size="sm"
              onClick={() => openPaymentPage(SUBSCRIPTION_PAYMENT_PAGES.PAY_OVERDUE)}
              disabled={isOpeningPaymentPage}
              data-testid={SETTINGS_PAGE_HANDLES.BILLING_PAY_OVERDUE}
            >
              {t("tenantSubscription.pastDue.pay")}
            </Button>
          )}
        </BillingNotice>
      )}
      {firstChargeAt && isActive && (
        <BillingNotice
          tone={BILLING_NOTICE_TONES.INFO}
          title={t("tenantSubscription.beforeFirstPayment.title")}
          description={t("tenantSubscription.beforeFirstPayment.description", {
            date: formatLocalizedDate(i18n.language, firstChargeAt, BILLING_DATE_PATTERN),
          })}
        />
      )}
      {firstChargeAt && isActive && endingPluginIds.length > 0 && (
        <BillingNotice
          tone={BILLING_NOTICE_TONES.WARNING}
          title={t("tenantSubscription.beforeFirstPayment.pluginsEndingTitle")}
          description={t("tenantSubscription.beforeFirstPayment.pluginsEnding", {
            plugins: listPlugins(endingPluginIds),
            date: formatLocalizedDate(i18n.language, firstChargeAt, BILLING_DATE_PATTERN),
          })}
          testId={SETTINGS_PAGE_HANDLES.BILLING_PLUGINS_ENDING}
        />
      )}
      {scheduledChange && isActive && (
        <BillingNotice
          tone={BILLING_NOTICE_TONES.INFO}
          title={t("tenantSubscription.scheduledChange.title", {
            date: formatLocalizedDate(
              i18n.language,
              scheduledChange.effectiveAt,
              BILLING_DATE_PATTERN,
            ),
          })}
          description={t("tenantSubscription.scheduledChange.description", {
            seats: scheduledChange.seats,
            plugins: listPlugins(scheduledChange.pluginIds),
            interval: t(`tenantSubscription.intervals.${scheduledChange.interval}`),
          })}
        >
          {canManage && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onWithdrawChange}
              data-testid={SETTINGS_PAGE_HANDLES.BILLING_WITHDRAW_CHANGE}
            >
              {t("tenantSubscription.scheduledChange.withdraw")}
            </Button>
          )}
        </BillingNotice>
      )}
      <SubscriptionOverview
        status={
          isFree && isCancelling
            ? t("tenantSubscription.details.freeEnding")
            : t(`tenantSubscription.statuses.${status}`)
        }
        isActive={isActive}
        nextPayment={nextPayment}
        facts={facts}
      />
    </SettingsSection>
  );
}
