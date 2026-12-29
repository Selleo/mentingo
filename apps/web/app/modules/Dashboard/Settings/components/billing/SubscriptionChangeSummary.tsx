import { useTranslation } from "react-i18next";

import { useChangeSubscription } from "~/api/mutations/admin/useChangeSubscription";
import { useSubscriptionChangeQuote } from "~/api/queries/admin/useSubscriptionChangeQuote";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import Loader from "~/modules/common/Loader/Loader";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import { BILLING_DATE_PATTERN, BILLING_NOTICE_TONES } from "./billing.constants";
import { formatBillingAmount, formatVatRate } from "./billing.utils";
import { BillingNotice } from "./BillingNotice";
import { BillingRows } from "./BillingRows";

import type { SubscriptionSelection } from "./billing.types";

type SubscriptionChangeSummaryProps = {
  selection: SubscriptionSelection;
  onChangePlan: () => void;
  onChanged: () => void;
};

/** What changes and is paid now, and what the subscription renews as. Both amounts are confirmed. */
export function SubscriptionChangeSummary({
  selection,
  onChangePlan,
  onChanged,
}: SubscriptionChangeSummaryProps) {
  const { t, i18n } = useTranslation();
  const { data: quote, error, isFetching } = useSubscriptionChangeQuote(selection);
  const {
    mutate: changeSubscription,
    isPending: isChanging,
    isSuccess: isChanged,
  } = useChangeSubscription();

  const changePlanButton = (
    <Button type="button" variant="outline" onClick={onChangePlan}>
      {t("tenantSubscription.summary.changePlan")}
    </Button>
  );

  if (error) {
    return (
      <SettingsSection
        title={t("tenantSubscription.change.summaryTitle")}
        footer={changePlanButton}
      >
        <BillingNotice
          tone={BILLING_NOTICE_TONES.WARNING}
          title={t("tenantSubscription.change.notPossible")}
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

  const { now, renewal, currency, vatBasisPoints } = quote;
  const renewalDate = formatLocalizedDate(i18n.language, renewal.startsAt, BILLING_DATE_PATTERN);

  const formatAmount = (amountMinor: number) =>
    formatBillingAmount(amountMinor, currency, i18n.language);

  const describePlan = ({
    seats,
    pluginIds,
  }: Pick<SubscriptionSelection, "seats" | "pluginIds">) => [
    { label: t("tenantSubscription.plan.seats"), value: seats },
    {
      label: t("tenantSubscription.plan.plugins"),
      value:
        pluginIds.map((pluginId) => t(`tenantSubscription.plugins.${pluginId}`)).join(", ") ||
        t("tenantSubscription.details.noPlugins"),
    },
  ];

  const confirmChange = () =>
    changeSubscription(
      {
        selection,
        expectedNowGrossMinor: now?.grossMinor ?? 0,
        expectedRenewalGrossMinor: renewal.grossMinor,
      },
      { onSuccess: ({ checkoutUrl }) => !checkoutUrl && onChanged() },
    );

  const isPaidNow = Boolean(now && now.grossMinor > 0);

  return (
    <SettingsSection
      title={t("tenantSubscription.change.summaryTitle")}
      description={t("tenantSubscription.change.summaryDescription")}
      contentClassName="flex flex-col gap-mds-24"
      data-testid={SETTINGS_PAGE_HANDLES.BILLING_CHANGE_SUMMARY}
      footer={
        <>
          {changePlanButton}
          <Button
            type="button"
            onClick={confirmChange}
            disabled={isFetching || isChanging || isChanged}
            data-testid={SETTINGS_PAGE_HANDLES.BILLING_CONFIRM_CHANGE}
          >
            {isPaidNow
              ? t("tenantSubscription.summary.orderAndPay")
              : t("tenantSubscription.change.confirm")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-mds-8">
        <h4 className="text-sm font-semibold text-mds-text">
          {t("tenantSubscription.change.now")}
        </h4>
        {now ? (
          <>
            <BillingRows
              rows={[
                ...describePlan(now),
                { label: t("tenantSubscription.summary.net"), value: formatAmount(now.totalMinor) },
                {
                  label: t("tenantSubscription.summary.vat", {
                    rate: formatVatRate(vatBasisPoints, i18n.language),
                  }),
                  value: formatAmount(now.vatMinor),
                },
                {
                  label: t("tenantSubscription.summary.gross"),
                  value: formatAmount(now.grossMinor),
                },
              ]}
            />
            <p className="text-xs leading-5 text-mds-text-muted">
              {isPaidNow
                ? t("tenantSubscription.change.proration", { date: renewalDate })
                : t("tenantSubscription.change.freeUntilRenewal", { date: renewalDate })}
            </p>
          </>
        ) : (
          <p className="text-sm text-mds-text">{t("tenantSubscription.change.nothingNow")}</p>
        )}
      </div>

      <div className="flex flex-col gap-mds-8">
        <h4 className="text-sm font-semibold text-mds-text">
          {t("tenantSubscription.change.fromRenewal", { date: renewalDate })}
        </h4>
        <BillingRows
          rows={[
            ...describePlan(renewal),
            {
              label: t(`tenantSubscription.intervals.${renewal.interval}`),
              value: t("tenantSubscription.change.withVat", {
                amount: formatAmount(renewal.grossMinor),
              }),
            },
          ]}
        />
      </div>

      <div className="flex flex-col gap-mds-8 text-sm leading-5 text-mds-text">
        <p>{t("tenantSubscription.summary.cancellation")}</p>
        <p>{t("tenantSubscription.summary.noRefunds")}</p>
      </div>
    </SettingsSection>
  );
}
