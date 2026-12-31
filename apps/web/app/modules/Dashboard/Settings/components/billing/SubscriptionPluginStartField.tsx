import { SUBSCRIPTION_PLUGIN_STARTS, type SubscriptionPluginStart } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import { BILLING_DATE_PATTERN } from "./billing.constants";

type SubscriptionPluginStartFieldProps = {
  nextPaymentAt: string;
  pluginsStart: SubscriptionPluginStart;
  onSelectStart: (pluginsStart: SubscriptionPluginStart) => void;
};

/** Whether added plugins are paid for and used now, or wait for the next payment. */
export function SubscriptionPluginStartField({
  nextPaymentAt,
  pluginsStart,
  onSelectStart,
}: SubscriptionPluginStartFieldProps) {
  const { t, i18n } = useTranslation();
  const date = formatLocalizedDate(i18n.language, nextPaymentAt, BILLING_DATE_PATTERN);

  return (
    <fieldset className="flex flex-col gap-mds-8">
      <legend className="field-label mb-mds-8 text-mds-text">
        {t("tenantSubscription.pluginStart.title")}
      </legend>
      <RadioGroup
        value={pluginsStart}
        onValueChange={(nextStart) => onSelectStart(nextStart as SubscriptionPluginStart)}
      >
        {Object.values(SUBSCRIPTION_PLUGIN_STARTS).map((startOption) => (
          <div key={startOption} className="flex items-start gap-mds-12">
            <RadioGroupItem
              id={`billing-plugin-start-${startOption}`}
              value={startOption}
              aria-describedby={`billing-plugin-start-${startOption}-description`}
              data-testid={SETTINGS_PAGE_HANDLES.billingPluginStart(startOption)}
            />
            <div className="flex flex-col gap-mds-4">
              <label
                htmlFor={`billing-plugin-start-${startOption}`}
                className="text-sm leading-5 text-mds-text"
              >
                {t(`tenantSubscription.pluginStart.${startOption}`, { date })}
              </label>
              <p
                id={`billing-plugin-start-${startOption}-description`}
                className="text-xs leading-5 text-mds-text-muted"
              >
                {t(`tenantSubscription.pluginStart.${startOption}_description`, { date })}
              </p>
            </div>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  );
}
