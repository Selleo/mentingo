import { isAdminSettings } from "~/utils/isAdminSettings";

import { DiscussionNotificationPreferences } from "./DiscussionNotificationPreferences";
import NotificationPreferences from "./NotificationPreferences";

import type { AdminSettings, UserSettings } from "../types";

interface NotificationsTabContentProps {
  hasDiscussions: boolean;
  settings: AdminSettings | UserSettings;
  isStacked?: boolean;
}

export function NotificationsTabContent({
  hasDiscussions,
  settings,
  isStacked,
}: NotificationsTabContentProps) {
  return (
    <>
      {hasDiscussions && (
        <DiscussionNotificationPreferences settings={settings} isStacked={isStacked} />
      )}
      {isAdminSettings(settings) && (
        <NotificationPreferences adminSettings={settings} isStacked={isStacked} />
      )}
    </>
  );
}
