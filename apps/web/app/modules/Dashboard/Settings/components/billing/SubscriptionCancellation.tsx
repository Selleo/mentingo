import { SUBSCRIPTION_STATUSES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useCancelSubscription } from "~/api/mutations/admin/useCancelSubscription";
import { Button } from "~/components/ui/button";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import { BILLING_MOMENT_PATTERN } from "./billing.constants";

import type { PaidSubscription } from "./billing.types";

type SubscriptionCancellationProps = {
  subscription: PaidSubscription;
  onClose: () => void;
};

/** The second and last step of cancelling: it only states what happens and when. */
export function SubscriptionCancellation({ subscription, onClose }: SubscriptionCancellationProps) {
  const { t, i18n } = useTranslation();
  const { mutate: cancelSubscription, isPending } = useCancelSubscription();

  const isOverdue = subscription.status === SUBSCRIPTION_STATUSES.PAST_DUE;
  const endDate = formatLocalizedDate(
    i18n.language,
    subscription.currentPeriodEndsAt,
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
            onClick={() => cancelSubscription(undefined, { onSuccess: onClose })}
            disabled={isPending}
            data-testid={SETTINGS_PAGE_HANDLES.BILLING_CONFIRM_CANCELLATION}
          >
            {t("tenantSubscription.cancellation.confirm")}
          </Button>
        </>
      }
    >
      {isOverdue ? (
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
