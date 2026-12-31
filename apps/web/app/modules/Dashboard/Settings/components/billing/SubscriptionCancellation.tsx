import { SUBSCRIPTION_CANCELLATION_EFFECTS } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useCancelSubscription } from "~/api/mutations/admin/useCancelSubscription";
import { Button } from "~/components/ui/button";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import { BILLING_MOMENT_PATTERN } from "./billing.constants";

import type { SubscriptionCancellationTerms } from "./billing.types";

type SubscriptionCancellationProps = {
  cancellation: SubscriptionCancellationTerms;
  onClose: () => void;
};

/** The second and last step of cancelling: it states what happens and when, and confirms exactly that. */
export function SubscriptionCancellation({ cancellation, onClose }: SubscriptionCancellationProps) {
  const { t, i18n } = useTranslation();
  const { mutate: cancelSubscription, isPending } = useCancelSubscription();

  const endsImmediately = cancellation.effect === SUBSCRIPTION_CANCELLATION_EFFECTS.IMMEDIATE;
  const endDate = formatLocalizedDate(
    i18n.language,
    cancellation.currentPeriodEndsAt,
    BILLING_MOMENT_PATTERN,
  );

  return (
    <SettingsSection
      title={t("tenantSubscription.cancellation.title")}
      contentClassName="flex flex-col gap-mds-8 text-sm leading-5 text-mds-text"
      data-testid={SETTINGS_PAGE_HANDLES.BILLING_CANCELLATION}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("tenantSubscription.cancellation.keep")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => cancelSubscription({ cancellation }, { onSuccess: onClose })}
            disabled={isPending}
            data-testid={SETTINGS_PAGE_HANDLES.BILLING_CONFIRM_CANCELLATION}
          >
            {t("tenantSubscription.cancellation.confirm")}
          </Button>
        </>
      }
    >
      {endsImmediately ? (
        <p>{t("tenantSubscription.cancellation.overdue")}</p>
      ) : (
        <>
          <p>{t("tenantSubscription.cancellation.accessUntil", { date: endDate })}</p>
          <p>{t("tenantSubscription.cancellation.resumable")}</p>
        </>
      )}
      <p>{t("tenantSubscription.cancellation.dataKept")}</p>
      <p>{t("tenantSubscription.summary.noRefunds")}</p>
    </SettingsSection>
  );
}
