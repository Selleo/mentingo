import { OnboardingPages, PERMISSIONS } from "@repo/shared";
import {
  Bell,
  Building2,
  LayoutGrid,
  LockKeyhole,
  LogIn,
  Palette,
  Plug,
  UserRound,
} from "lucide-react";
import { Suspense, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { useConfigurationState } from "~/api/queries/admin/useConfigurationState";
import { useGoogleCalendarConnection } from "~/api/queries/calendar/useGoogleCalendarConnection";
import { useMicrosoftCalendarConnection } from "~/api/queries/calendar/useMicrosoftCalendarConnection";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { useUserSettings } from "~/api/queries/useUserSettings";
import { hasAnyPermission, hasPermission } from "~/common/permissions/permission.utils";
import { PageWrapper } from "~/components/PageWrapper";
import { usePermissions } from "~/hooks/usePermissions";
import Loader from "~/modules/common/Loader/Loader";
import CustomizePlatformTabContent from "~/modules/Dashboard/Settings/components/admin/CustomizePlatformTabContent";
import { isAdminSettings } from "~/utils/isAdminSettings";
import { setPageTitle } from "~/utils/setPageTitle";

import { SETTINGS_PAGE_HANDLES } from "../../../../e2e/data/settings/handles";
import { useTourSetup } from "../../Onboarding/hooks/useTourSetup";
import { studentSettingsSteps } from "../../Onboarding/routes/student";

import AccountTabContent from "./components/AccountTabContent";
import { FeaturesTabContent } from "./components/admin/features/FeaturesTabContent";
import { LoginMethodsTabContent } from "./components/admin/LoginMethodsTabContent";
import OrganizationTabContent from "./components/admin/OrganizationTabContent";
import { IntegrationsTabContent } from "./components/IntegrationsTabContent";
import { NotificationsTabContent } from "./components/NotificationsTabContent";
import { SecurityTabContent } from "./components/SecurityTabContent";
import { SettingsNavigationTabs } from "./components/SettingsNavigationTabs";
import { SETTINGS_TABS } from "./constants";

import type { SettingsTab } from "./components/SettingsNavigationTabs";
import type { MetaFunction } from "@remix-run/react";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.settings");

export default function SettingsPage() {
  const { t } = useTranslation();

  const { permissions } = usePermissions();

  const {
    canManageEnvs,
    canManageCourses,
    canManageIntegrationApi,
    canManageDirectorySync,
    canUpdateLearningProgress,
    canManageUsers,
    canManageSettings,
    canUpdateOwnAccount,
    canReadForum,
    canReadCourseDiscussions,
  } = useMemo(() => {
    return {
      canReadForum: hasPermission(permissions, PERMISSIONS.FORUM_READ),
      canReadCourseDiscussions: hasPermission(permissions, PERMISSIONS.COURSE_DISCUSSION_READ),
      canManageEnvs: hasPermission(permissions, PERMISSIONS.ENV_MANAGE),
      canManageCourses: hasAnyPermission(permissions, [
        PERMISSIONS.COURSE_UPDATE,
        PERMISSIONS.COURSE_UPDATE_OWN,
      ]),
      canManageIntegrationApi: hasPermission(permissions, PERMISSIONS.INTEGRATION_KEY_MANAGE),
      canManageDirectorySync: hasPermission(permissions, PERMISSIONS.DIRECTORY_SYNC_MANAGE),
      canUpdateLearningProgress: hasPermission(permissions, PERMISSIONS.LEARNING_PROGRESS_UPDATE),
      canManageUsers: hasPermission(permissions, PERMISSIONS.USER_MANAGE),
      canManageSettings: hasPermission(permissions, PERMISSIONS.SETTINGS_MANAGE),
      canUpdateOwnAccount: hasPermission(permissions, PERMISSIONS.ACCOUNT_UPDATE_SELF),
    };
  }, [permissions]);

  const { data: user, isLoading: isLoadingUser } = useCurrentUser();
  const isSupportMode = Boolean(user?.isSupportMode);
  const { data: userSettings, isLoading: isLoadingUserSettings } = useUserSettings(!isSupportMode);
  const { data: globalSettings, isLoading: isLoadingGlobalSettings } = useGlobalSettings();
  const { data: microsoftCalendarConnection } = useMicrosoftCalendarConnection(!isSupportMode);
  const { data: googleCalendarConnection } = useGoogleCalendarConnection(!isSupportMode);
  const { data: configurationState } = useConfigurationState({
    enabled: canManageEnvs,
  });

  const isLoading =
    (isSupportMode ? false : isLoadingUserSettings) || isLoadingGlobalSettings || isLoadingUser;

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

  const isUserSettings = (
    settings: typeof userSettings,
  ): settings is { language: string } & typeof userSettings => {
    return settings != null && "language" in settings;
  };

  const accountSettings = isUserSettings(userSettings) ? userSettings : { language: "en" };
  const hasConfigurationIssues = Boolean(
    canManageEnvs && configurationState?.hasIssues && !configurationState?.isWarningDismissed,
  );
  const hasDiscussions =
    Boolean(globalSettings?.forumEnabled && canReadForum) ||
    Boolean(globalSettings?.courseDiscussionsEnabled && canReadCourseDiscussions);
  const hasNotificationSettings = hasDiscussions || isAdminSettings(accountSettings);
  const hasIntegrationsAvailable =
    canManageIntegrationApi ||
    canManageDirectorySync ||
    Boolean(microsoftCalendarConnection?.available) ||
    Boolean(googleCalendarConnection?.available);
  const hasPersonalSettings = !isSupportMode;
  const hasOrganizationSettings = canManageSettings && Boolean(globalSettings);

  const tabs: SettingsTab[] = [
    ...(hasPersonalSettings
      ? [
          {
            value: SETTINGS_TABS.ACCOUNT,
            label: t("settings.tabs.account"),
            icon: UserRound,
            tabTestId: SETTINGS_PAGE_HANDLES.ACCOUNT_TAB,
            contentTestId: SETTINGS_PAGE_HANDLES.ACCOUNT_CONTENT,
            content: (
              <AccountTabContent
                canEditPersonalDetails={canUpdateOwnAccount}
                canEditContactDetails={canManageCourses || canManageUsers}
                canResetOnboarding={canUpdateLearningProgress}
              />
            ),
          },
        ]
      : []),
    ...(hasPersonalSettings && hasNotificationSettings
      ? [
          {
            value: SETTINGS_TABS.NOTIFICATIONS,
            label: t("settings.tabs.notifications"),
            icon: Bell,
            tabTestId: SETTINGS_PAGE_HANDLES.NOTIFICATIONS_TAB,
            contentTestId: SETTINGS_PAGE_HANDLES.NOTIFICATIONS_CONTENT,
            content: (
              <NotificationsTabContent hasDiscussions={hasDiscussions} settings={accountSettings} />
            ),
          },
        ]
      : []),
    ...(hasPersonalSettings
      ? [
          {
            value: SETTINGS_TABS.SECURITY,
            label: t("settings.tabs.security"),
            icon: LockKeyhole,
            tabTestId: SETTINGS_PAGE_HANDLES.SECURITY_TAB,
            contentTestId: SETTINGS_PAGE_HANDLES.SECURITY_CONTENT,
            content: <SecurityTabContent />,
          },
        ]
      : []),
    ...(hasOrganizationSettings && globalSettings
      ? [
          {
            value: SETTINGS_TABS.ORGANIZATION,
            label: t("settings.tabs.organization"),
            icon: Building2,
            tabTestId: SETTINGS_PAGE_HANDLES.ORGANIZATION_TAB,
            contentTestId: SETTINGS_PAGE_HANDLES.ORGANIZATION_CONTENT,
            warningTestId: hasConfigurationIssues
              ? SETTINGS_PAGE_HANDLES.ORGANIZATION_WARNING_INDICATOR
              : undefined,
            content: (
              <OrganizationTabContent
                globalSettings={globalSettings}
                canManageUsers={canManageUsers}
              />
            ),
          },
          {
            value: SETTINGS_TABS.LOGIN_METHODS,
            label: t("settings.tabs.loginMethods"),
            icon: LogIn,
            tabTestId: SETTINGS_PAGE_HANDLES.LOGIN_METHODS_TAB,
            contentTestId: SETTINGS_PAGE_HANDLES.LOGIN_METHODS_CONTENT,
            content: (
              <LoginMethodsTabContent
                globalSettings={globalSettings}
                canManageEnvs={canManageEnvs}
              />
            ),
          },
          {
            value: SETTINGS_TABS.PLATFORM_CUSTOMIZATION,
            label: t("settings.tabs.platformCustomization"),
            icon: Palette,
            tabTestId: SETTINGS_PAGE_HANDLES.PLATFORM_CUSTOMIZATION_TAB,
            contentTestId: SETTINGS_PAGE_HANDLES.PLATFORM_CUSTOMIZATION_CONTENT,
            content: <CustomizePlatformTabContent globalSettings={globalSettings} />,
          },
          {
            value: SETTINGS_TABS.FEATURES,
            label: t("settings.tabs.features"),
            icon: LayoutGrid,
            tabTestId: SETTINGS_PAGE_HANDLES.FEATURES_TAB,
            contentTestId: SETTINGS_PAGE_HANDLES.FEATURES_CONTENT,
            content: (
              <FeaturesTabContent globalSettings={globalSettings} canManageEnvs={canManageEnvs} />
            ),
          },
        ]
      : []),
    ...(hasPersonalSettings && hasIntegrationsAvailable
      ? [
          {
            value: SETTINGS_TABS.INTEGRATIONS,
            label: t("settings.tabs.integrations"),
            icon: Plug,
            tabTestId: SETTINGS_PAGE_HANDLES.INTEGRATIONS_TAB,
            contentTestId: SETTINGS_PAGE_HANDLES.INTEGRATIONS_CONTENT,
            content: (
              <IntegrationsTabContent
                canAccessIntegrationApi={canManageIntegrationApi}
                canManageDirectorySync={canManageDirectorySync}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <PageWrapper
      className="flex flex-col pb-12 *:h-min md:pb-12 3xl:pb-12"
      breadcrumbs={[{ title: t("settings.breadcrumbs.settings"), href: "/settings" }]}
    >
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center">
            <Loader />
          </div>
        }
      >
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader />
          </div>
        ) : (
          <SettingsNavigationTabs tabs={tabs} />
        )}
      </Suspense>
    </PageWrapper>
  );
}
