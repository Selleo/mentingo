import { OnboardingPages, PERMISSIONS } from "@repo/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { hasPermission } from "~/common/permissions/permission.utils";
import { PageWrapper } from "~/components/PageWrapper";
import { usePermissions } from "~/hooks/usePermissions";
import Loader from "~/modules/common/Loader/Loader";
import { setPageTitle } from "~/utils/setPageTitle";

import { useTourSetup } from "../../Onboarding/hooks/useTourSetup";
import { studentSettingsSteps } from "../../Onboarding/routes/student";

import { SettingsNavigationTabs } from "./components/SettingsNavigationTabs";
import { useBillingTab } from "./hooks/useBillingTab";
import { useSettingsTabs } from "./hooks/useSettingsTabs";

import type { MetaFunction } from "@remix-run/react";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.settings");

export default function SettingsPage() {
  const { t } = useTranslation();
  const { permissions } = usePermissions();
  const { data: user } = useCurrentUser();
  const { tabs, isLoading: isLoadingTabs } = useSettingsTabs();
  const { billingTabs, isLoading: isLoadingBilling } = useBillingTab();
  const isLoading = isLoadingTabs || isLoadingBilling;

  const canUpdateLearningProgress = hasPermission(
    permissions,
    PERMISSIONS.LEARNING_PROGRESS_UPDATE,
  );
  const steps = useMemo(
    () => (canUpdateLearningProgress ? studentSettingsSteps(t) : []),
    [canUpdateLearningProgress, t],
  );

  useTourSetup({
    steps,
    hasCompletedTour: user?.onboardingStatus.settings,
    isLoading,
    page: OnboardingPages.SETTINGS,
  });

  return (
    <PageWrapper
      className="flex flex-col pb-12 *:h-min md:pb-12 3xl:pb-12"
      breadcrumbs={[{ title: t("settings.breadcrumbs.settings"), href: "/settings" }]}
    >
      {isLoading ? (
        <div className="flex h-full items-center justify-center">
          <Loader />
        </div>
      ) : (
        <SettingsNavigationTabs tabs={[...tabs, ...billingTabs]} />
      )}
    </PageWrapper>
  );
}
