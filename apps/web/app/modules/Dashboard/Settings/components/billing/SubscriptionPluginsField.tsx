import { SUBSCRIPTION_PLUGINS } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { StatusBadge } from "~/components/ui/status-badge";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import { BILLING_DATE_PATTERN } from "./billing.constants";
import { BillingCheckbox } from "./BillingCheckbox";

import type { SubscriptionPluginId, TenantSubscription } from "./billing.types";

type SubscriptionPluginsFieldProps = Pick<
  TenantSubscription,
  "availablePluginIds" | "enabledPluginIds" | "pluginIdsKeptOnlyByPlan"
> & {
  /** When plugins left out of the plan are switched off; null when that happens on payment. */
  planStartsAt: string | null;
  selectedPluginIds: SubscriptionPluginId[];
  onSelectPlugins: (pluginIds: SubscriptionPluginId[]) => void;
};

/** Every plugin, so the ones that cannot be bought yet or are about to be switched off are explained. */
export function SubscriptionPluginsField({
  availablePluginIds,
  enabledPluginIds,
  pluginIdsKeptOnlyByPlan,
  planStartsAt,
  selectedPluginIds,
  onSelectPlugins,
}: SubscriptionPluginsFieldProps) {
  const { t, i18n } = useTranslation();

  const describePlugin = (pluginId: SubscriptionPluginId) => {
    if (!availablePluginIds.includes(pluginId)) return t("tenantSubscription.plan.pluginNotSetUp");
    if (selectedPluginIds.includes(pluginId) || !pluginIdsKeptOnlyByPlan.includes(pluginId)) return;
    if (!planStartsAt) return t("tenantSubscription.plan.pluginEndsWithPurchase");

    return t("tenantSubscription.plan.pluginEndsOn", {
      date: formatLocalizedDate(i18n.language, planStartsAt, BILLING_DATE_PATTERN),
    });
  };

  return (
    <fieldset className="flex flex-col gap-mds-8">
      <legend className="field-label mb-mds-8 text-mds-text">
        {t("tenantSubscription.plan.plugins")}
      </legend>
      {Object.values(SUBSCRIPTION_PLUGINS).map((pluginId) => (
        <BillingCheckbox
          key={pluginId}
          id={`billing-plugin-${pluginId}`}
          checked={selectedPluginIds.includes(pluginId)}
          disabled={!availablePluginIds.includes(pluginId)}
          description={describePlugin(pluginId)}
          onCheckedChange={(isChecked) =>
            onSelectPlugins(
              isChecked
                ? [...selectedPluginIds, pluginId]
                : selectedPluginIds.filter((selectedId) => selectedId !== pluginId),
            )
          }
          testId={SETTINGS_PAGE_HANDLES.billingPlugin(pluginId)}
        >
          <span className="flex flex-wrap items-center gap-mds-8">
            {t(`tenantSubscription.plugins.${pluginId}`)}
            {enabledPluginIds.includes(pluginId) && (
              <StatusBadge variant="success">{t("tenantSubscription.plan.pluginOn")}</StatusBadge>
            )}
          </span>
        </BillingCheckbox>
      ))}
    </fieldset>
  );
}
