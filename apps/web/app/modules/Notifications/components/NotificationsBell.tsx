import { Bell } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useUnreadAnnouncementsCount } from "~/api/queries/useUnreadAnnouncementsCount";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";

import { NOTIFICATIONS_HANDLES } from "../handles";

import { NotificationsPopover } from "./NotificationsPopover";

const MAX_BADGE_COUNT = 99;

/** Top bar bell: unread count badge and the notifications popover. */
export function NotificationsBell() {
  const { t } = useTranslation();

  const { data } = useUnreadAnnouncementsCount();

  const unreadCount = data?.unreadCount ?? 0;

  const label =
    unreadCount > 0
      ? t("topBar.notificationsUnread", { count: unreadCount })
      : t("navigationSideBar.notifications");

  return (
    <Popover>
      <PopoverTrigger
        aria-label={label}
        title={label}
        data-testid={NOTIFICATIONS_HANDLES.TRIGGER}
        className="relative grid size-mds-control-height-sm place-items-center rounded-full text-mds-text-secondary transition-colors hover:bg-mds-bg-subtle hover:text-mds-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
      >
        <Bell className="size-mds-icon-md" aria-hidden />
        {unreadCount > 0 && (
          <span
            aria-hidden
            data-testid={NOTIFICATIONS_HANDLES.UNREAD_BADGE}
            className="absolute -right-0.5 -top-0.5 grid h-mds-icon-sm min-w-mds-icon-sm place-items-center rounded-full bg-error-500 px-1 text-xs font-semibold leading-none text-mds-text-inverse"
          >
            {Math.min(unreadCount, MAX_BADGE_COUNT)}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-[calc(100vw-2rem)] max-w-[560px] rounded-2xl border-neutral-200 bg-white p-5 shadow-mds-beautiful"
      >
        <NotificationsPopover />
      </PopoverContent>
    </Popover>
  );
}
