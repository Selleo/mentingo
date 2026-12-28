import { PERMISSIONS } from "@repo/shared";

import { useCurrentUser } from "~/api/queries";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { useUserSettings } from "~/api/queries/useUserSettings";
import { usePermissions } from "~/hooks/usePermissions";
import { isAdminSettings } from "~/utils/isAdminSettings";

/** Decides whether the Notifications settings tab exists, for the tab itself and for links to it. */
export const useNotificationSettingsAvailability = () => {
  const { data: currentUser } = useCurrentUser();
  const isSupportMode = Boolean(currentUser?.isSupportMode);
  const { data: userSettings } = useUserSettings(!isSupportMode);
  const { data: globalSettings } = useGlobalSettings();
  const { hasAccess: canReadForum } = usePermissions({ required: PERMISSIONS.FORUM_READ });
  const { hasAccess: canReadCourseDiscussions } = usePermissions({
    required: PERMISSIONS.COURSE_DISCUSSION_READ,
  });

  const hasDiscussions =
    Boolean(globalSettings?.forumEnabled && canReadForum) ||
    Boolean(globalSettings?.courseDiscussionsEnabled && canReadCourseDiscussions);
  const hasAdminNotifications = Boolean(userSettings && isAdminSettings(userSettings));

  return {
    settings: userSettings,
    hasDiscussions,
    hasNotificationSettings: !isSupportMode && (hasDiscussions || hasAdminNotifications),
  };
};
