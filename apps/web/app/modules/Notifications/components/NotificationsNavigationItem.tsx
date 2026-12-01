import { NavLink } from "@remix-run/react";
import { Bell } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useUnreadAnnouncementsCount } from "~/api/queries/useUnreadAnnouncementsCount";
import { cn } from "~/lib/utils";

import { NOTIFICATIONS_HANDLES } from "../handles";

type NotificationsNavigationItemProps = {
  className?: string;
  showLabel: boolean;
  onMobileNavigate?: () => void;
};

/** Notifications link in the mobile menu. On desktop the top bar shows NotificationsBell instead. */
export function NotificationsNavigationItem({
  className,
  showLabel,
  onMobileNavigate,
}: NotificationsNavigationItemProps) {
  const { t } = useTranslation();

  const { data } = useUnreadAnnouncementsCount();

  const unreadCount = data?.unreadCount ?? 0;

  return (
    <li className={className} id="notifications">
      <NavLink
        to="/notifications"
        onClick={onMobileNavigate}
        className={({ isActive }) =>
          cn(
            "relative flex w-full items-center gap-x-3 rounded-lg border border-transparent bg-white px-4 py-3.5 text-neutral-900 hover:border-primary-200 body-sm-md",
            {
              "justify-center": !showLabel,
              "border-primary-200 text-primary-800": isActive,
            },
          )
        }
        data-testid={NOTIFICATIONS_HANDLES.MOBILE_TRIGGER}
      >
        {({ isActive }) => (
          <>
            <Bell className={cn("size-6", { "text-primary-700": isActive })} aria-hidden />
            <span
              className={cn("line-clamp-1 overflow-hidden truncate whitespace-nowrap capitalize", {
                "sr-only": !showLabel,
              })}
            >
              {t("navigationSideBar.notifications")}
            </span>
            {unreadCount > 0 && (
              <span
                className="absolute right-2 top-1/2 grid aspect-square min-w-5 -translate-y-1/2 place-items-center rounded-full bg-error-500 text-center text-[10px] font-semibold leading-4 text-white"
                data-testid={NOTIFICATIONS_HANDLES.UNREAD_BADGE}
              >
                <span>{Math.min(unreadCount, 99)}</span>
              </span>
            )}
          </>
        )}
      </NavLink>
    </li>
  );
}
