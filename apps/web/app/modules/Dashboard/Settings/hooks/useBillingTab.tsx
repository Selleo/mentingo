import { useSearchParams } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { CreditCard } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useTenantSubscription } from "~/api/queries/admin/useTenantSubscription";
import { hasPermission } from "~/common/permissions/permission.utils";
import { usePermissions } from "~/hooks/usePermissions";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";
import { BillingTabContent } from "../components/billing/BillingTabContent";
import { SETTINGS_TAB_QUERY_PARAM, SETTINGS_TABS } from "../constants";

import type { SettingsTab } from "../components/SettingsNavigationTabs";

/**
 * The billing tab, for organizations that manage their subscription here. When that cannot be checked,
 * only someone who opened billing directly sees the tab, so organizations billed by hand never do.
 */
export function useBillingTab() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { permissions } = usePermissions();

  const canManageSubscription = hasPermission(permissions, PERMISSIONS.SUBSCRIPTION_MANAGE);
  const isBillingRequested = searchParams.get(SETTINGS_TAB_QUERY_PARAM) === SETTINGS_TABS.BILLING;

  const {
    data: tenantSubscription,
    isLoading,
    isError,
  } = useTenantSubscription({ enabled: canManageSubscription });

  const isAvailable =
    canManageSubscription && Boolean(tenantSubscription || (isError && isBillingRequested));

  const billingTabs: SettingsTab[] = isAvailable
    ? [
        {
          value: SETTINGS_TABS.BILLING,
          label: t("settings.tabs.billing"),
          icon: CreditCard,
          tabTestId: SETTINGS_PAGE_HANDLES.BILLING_TAB,
          contentTestId: SETTINGS_PAGE_HANDLES.BILLING_CONTENT,
          content: <BillingTabContent />,
        },
      ]
    : [];

  return { billingTabs, isLoading: isBillingRequested && isLoading };
}
