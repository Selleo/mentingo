import { isAdminSettings } from "~/utils/isAdminSettings";

import { DiscussionNotificationPreferences } from "./DiscussionNotificationPreferences";
import NotificationPreferences from "./NotificationPreferences";

import type { AdminSettings, UserSettings } from "../types";

interface NotificationsTabContentProps {
  hasDiscussions: boolean;
  settings: AdminSettings | UserSettings;
}

export function NotificationsTabContent({
  hasDiscussions,
  settings,
}: NotificationsTabContentProps) {
  return (
    <>
      {hasDiscussions && <DiscussionNotificationPreferences settings={settings} />}
      {isAdminSettings(settings) && <NotificationPreferences adminSettings={settings} />}
    </>
  );
}
