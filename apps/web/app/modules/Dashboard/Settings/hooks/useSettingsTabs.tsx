import { PERMISSIONS } from "@repo/shared";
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
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { useConfigurationState } from "~/api/queries/admin/useConfigurationState";
import { useGoogleCalendarConnection } from "~/api/queries/calendar/useGoogleCalendarConnection";
import { useMicrosoftCalendarConnection } from "~/api/queries/calendar/useMicrosoftCalendarConnection";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { useUserSettings } from "~/api/queries/useUserSettings";
import { hasAnyPermission, hasPermission } from "~/common/permissions/permission.utils";
import { usePermissions } from "~/hooks/usePermissions";
import { isAdminSettings } from "~/utils/isAdminSettings";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";
import AccountTabContent from "../components/AccountTabContent";
import CustomizePlatformTabContent from "../components/admin/CustomizePlatformTabContent";
import { FeaturesTabContent } from "../components/admin/features/FeaturesTabContent";
import { LoginMethodsTabContent } from "../components/admin/LoginMethodsTabContent";
import OrganizationTabContent from "../components/admin/OrganizationTabContent";
import { IntegrationsTabContent } from "../components/IntegrationsTabContent";
import { NotificationsTabContent } from "../components/NotificationsTabContent";
import { SecurityTabContent } from "../components/SecurityTabContent";
import { SETTINGS_TABS } from "../constants";

import type { SettingsTab } from "../components/SettingsNavigationTabs";

/** Builds the settings tabs the current user may open, in display order. */
export function useSettingsTabs() {
  const { t } = useTranslation();
  const { permissions } = usePermissions();

  const canReadForum = hasPermission(permissions, PERMISSIONS.FORUM_READ);
  const canReadCourseDiscussions = hasPermission(permissions, PERMISSIONS.COURSE_DISCUSSION_READ);
  const canManageEnvs = hasPermission(permissions, PERMISSIONS.ENV_MANAGE);
  const canManageCourses = hasAnyPermission(permissions, [
    PERMISSIONS.COURSE_UPDATE,
    PERMISSIONS.COURSE_UPDATE_OWN,
  ]);
  const canManageIntegrationApi = hasPermission(permissions, PERMISSIONS.INTEGRATION_KEY_MANAGE);
  const canManageDirectorySync = hasPermission(permissions, PERMISSIONS.DIRECTORY_SYNC_MANAGE);
  const canUpdateLearningProgress = hasPermission(
    permissions,
    PERMISSIONS.LEARNING_PROGRESS_UPDATE,
  );
  const canManageUsers = hasPermission(permissions, PERMISSIONS.USER_MANAGE);
  const canManageSettings = hasPermission(permissions, PERMISSIONS.SETTINGS_MANAGE);
  const canUpdateOwnAccount = hasPermission(permissions, PERMISSIONS.ACCOUNT_UPDATE_SELF);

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

  const accountTab: SettingsTab = {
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
  };
  const notificationsTab: SettingsTab = {
    value: SETTINGS_TABS.NOTIFICATIONS,
    label: t("settings.tabs.notifications"),
    icon: Bell,
    tabTestId: SETTINGS_PAGE_HANDLES.NOTIFICATIONS_TAB,
    contentTestId: SETTINGS_PAGE_HANDLES.NOTIFICATIONS_CONTENT,
    content: <NotificationsTabContent hasDiscussions={hasDiscussions} settings={accountSettings} />,
  };
  const securityTab: SettingsTab = {
    value: SETTINGS_TABS.SECURITY,
    label: t("settings.tabs.security"),
    icon: LockKeyhole,
    tabTestId: SETTINGS_PAGE_HANDLES.SECURITY_TAB,
    contentTestId: SETTINGS_PAGE_HANDLES.SECURITY_CONTENT,
    content: <SecurityTabContent />,
  };
  const integrationsTab: SettingsTab = {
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
  };

  const getOrganizationTabs = (): SettingsTab[] => {
    if (!canManageSettings || !globalSettings) return [];

    return [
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
          <OrganizationTabContent globalSettings={globalSettings} canManageUsers={canManageUsers} />
        ),
      },
      {
        value: SETTINGS_TABS.LOGIN_METHODS,
        label: t("settings.tabs.loginMethods"),
        icon: LogIn,
        tabTestId: SETTINGS_PAGE_HANDLES.LOGIN_METHODS_TAB,
        contentTestId: SETTINGS_PAGE_HANDLES.LOGIN_METHODS_CONTENT,
        content: (
          <LoginMethodsTabContent globalSettings={globalSettings} canManageEnvs={canManageEnvs} />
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
    ];
  };

  const getTabs = (): SettingsTab[] => {
    if (isSupportMode) return getOrganizationTabs();

    return [
      accountTab,
      ...(hasNotificationSettings ? [notificationsTab] : []),
      securityTab,
      ...getOrganizationTabs(),
      ...(hasIntegrationsAvailable ? [integrationsTab] : []),
    ];
  };

  return { tabs: getTabs(), isLoading };
}
