import { CalendarClock, CalendarX, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useStartSubscriptionCheckout } from "~/api/mutations/admin/useStartSubscriptionCheckout";
import { Button } from "~/components/ui/button";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import { BILLING_DATE_PATTERN } from "./billing.constants";
import { formatBillingAmount, formatVatRate } from "./billing.utils";
import { BillingPrice } from "./BillingPrice";
import { BillingTerms } from "./BillingTerms";
import { PurchaseConfirmation } from "./PurchaseConfirmation";

import type {
  LegalDocument,
  SubscriptionInvitation,
  SubscriptionQuote,
  SubscriptionSelection,
} from "./billing.types";
import type { ReactNode } from "react";
import type { StartSubscriptionCheckoutBody } from "~/api/generated-api";

type SubscriptionOrderProps = {
  selection: SubscriptionSelection;
  quote: SubscriptionQuote;
  /** Set when accepting an offer, which is charged later instead of now. */
  invitation?: SubscriptionInvitation;
  legalDocuments: LegalDocument[];
  canOrder: boolean;
  isRefreshingPrice?: boolean;
  secondaryAction?: ReactNode;
};

/** The exact order: price with VAT, renewal, cancellation and what the customer agrees to. */
export function SubscriptionOrder({
  selection,
  quote,
  invitation,
  legalDocuments,
  canOrder,
  isRefreshingPrice = false,
  secondaryAction,
}: SubscriptionOrderProps) {
  const { t, i18n } = useTranslation();
  const {
    mutate: startCheckout,
    isPending: isStartingCheckout,
    isSuccess: isOpeningPaymentPage,
  } = useStartSubscriptionCheckout();
  const [confirmation, setConfirmation] = useState<Omit<
    StartSubscriptionCheckoutBody["confirmation"],
    "expectedGrossMinor"
  > | null>(null);

  const formatAmount = (amountMinor: number) =>
    formatBillingAmount(amountMinor, quote.currency, i18n.language);
  const formatDate = (date: string) =>
    formatLocalizedDate(i18n.language, date, BILLING_DATE_PATTERN);

  const rows = [
    {
      label: t("tenantSubscription.summary.platform", { seats: selection.seats }),
      value: formatAmount(quote.platformMinor),
    },
    ...quote.plugins.map(({ pluginId, amountMinor }) => ({
      label: t(`tenantSubscription.plugins.${pluginId}`),
      value: formatAmount(amountMinor),
    })),
    ...(quote.plugins.length > 0
      ? [{ label: t("tenantSubscription.summary.net"), value: formatAmount(quote.totalMinor) }]
      : []),
    {
      label: t("tenantSubscription.summary.vat", {
        rate: formatVatRate(quote.vatBasisPoints, i18n.language),
      }),
      value: formatAmount(quote.vatMinor),
    },
  ];

  const terms = [
    ...(invitation
      ? [
          {
            icon: CalendarClock,
            text: t("tenantSubscription.invitation.description", {
              date: formatDate(invitation.firstChargeAt),
            }),
          },
        ]
      : []),
    {
      icon: RefreshCw,
      text: t(`tenantSubscription.summary.renewal.${selection.interval}`, {
        date: formatDate(quote.renewsAt),
        amount: formatAmount(quote.grossMinor),
      }),
    },
    { icon: CalendarX, text: t("tenantSubscription.summary.cancellation") },
  ];

  const isBusy = isRefreshingPrice || isStartingCheckout || isOpeningPaymentPage;

  const order = () => {
    if (!confirmation) return;

    startCheckout({
      selection,
      confirmation: { ...confirmation, expectedGrossMinor: quote.grossMinor },
      ...(invitation && { invitationId: invitation.id }),
    });
  };

  return (
    <SettingsSection
      title={t(
        invitation ? "tenantSubscription.invitation.title" : "tenantSubscription.summary.title",
      )}
      description={t(`tenantSubscription.intervals.${selection.interval}`)}
      contentClassName="flex flex-col gap-mds-24"
      data-testid={SETTINGS_PAGE_HANDLES.BILLING_SUMMARY}
      footer={
        <>
          {secondaryAction}
          {canOrder && (
            <Button
              type="button"
              onClick={order}
              disabled={!confirmation || isBusy}
              data-testid={SETTINGS_PAGE_HANDLES.BILLING_ORDER}
            >
              {t(
                invitation
                  ? "tenantSubscription.invitation.accept"
                  : "tenantSubscription.summary.orderAndPay",
              )}
            </Button>
          )}
        </>
      }
    >
      <BillingPrice
        label={
          invitation
            ? t("tenantSubscription.invitation.firstPayment", {
                date: formatDate(invitation.firstChargeAt),
              })
            : t("tenantSubscription.summary.gross")
        }
        amount={formatAmount(quote.grossMinor)}
        rows={rows}
      />
      <BillingTerms terms={terms} />
      {canOrder && (
        <PurchaseConfirmation legalDocuments={legalDocuments} onChange={setConfirmation} />
      )}
    </SettingsSection>
  );
}
