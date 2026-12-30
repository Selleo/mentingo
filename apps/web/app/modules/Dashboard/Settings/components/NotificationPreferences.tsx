import { useTranslation } from "react-i18next";

import { useChangeFinishedCourseNotification } from "~/api/mutations/admin/useChangeFinishedCourseNotification";
import { useChangeNewUserEmailNotification } from "~/api/mutations/admin/useChangeNewUserEmailNotification";
import { useChangeOverdueCourseNotification } from "~/api/mutations/admin/useChangeOverdueCourseNotification";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";

import { SettingItem } from "./SettingItem";
import { SettingsSection } from "./SettingsSection";

import type { AdminSettings } from "../types";

interface NotificationPreferencesProps {
  adminSettings: AdminSettings;
  isStacked?: boolean;
}

export default function NotificationPreferences({
  adminSettings,
  isStacked,
}: NotificationPreferencesProps) {
  const { t } = useTranslation();

  const { mutate: changeNewUserEmailNotification } = useChangeNewUserEmailNotification();
  const { mutate: changeFinishedCourseNotification } = useChangeFinishedCourseNotification();
  const { mutate: changeOverdueCourseNotification } = useChangeOverdueCourseNotification();

  const handleNotificationChange = () => {
    changeNewUserEmailNotification();
  };

  return (
    <SettingsSection
      isStacked={isStacked}
      id="admin-notifications-preferences"
      data-testid={SETTINGS_PAGE_HANDLES.NOTIFICATION_PREFERENCES_CARD}
      title={t("adminPreferences.notificationSettings")}
      contentClassName="flex flex-col divide-y divide-mds-border"
    >
      <SettingItem
        id="newUserNotifications"
        label={t("adminPreferences.field.newUserNotifications")}
        description={t("adminPreferences.field.newUserNotificationsDescription")}
        checked={adminSettings.adminNewUserNotification}
        onCheckedChange={handleNotificationChange}
      />
      <SettingItem
        id="finishedCourseNotification"
        label={t("adminPreferences.field.finishedCourseNotification")}
        description={t("adminPreferences.field.finishedCourseNotificationDescription")}
        checked={adminSettings.adminFinishedCourseNotification}
        onCheckedChange={changeFinishedCourseNotification}
      />
      <SettingItem
        id="studentsWithOverdueCourseNotification"
        label={t("adminPreferences.field.studentsWithOverdueCourseNotification")}
        description={t("adminPreferences.field.studentsWithOverdueCourseNotificationDescription")}
        checked={adminSettings.adminOverdueCourseNotification}
        onCheckedChange={changeOverdueCourseNotification}
      />
    </SettingsSection>
  );
}
