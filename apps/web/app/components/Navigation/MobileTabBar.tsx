import { NavLink, useLocation } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { Bell, BookOpen, LayoutGrid, Sparkles, User } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { useUnreadAnnouncementsCount } from "~/api/queries/useUnreadAnnouncementsCount";
import { matchesRequirement } from "~/common/permissions/permission.utils";
import { routeAccessConfig } from "~/config/routeAccessConfig";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";
import { shouldHideTopbarAndSidebar } from "~/modules/Admin/Admin.layout";

import { NAVIGATION_HANDLES } from "../../../e2e/data/navigation/handles";

import { NAVIGATION_ICON_STROKE_WIDTH } from "./NavigationIcon";

import type { LucideIcon } from "lucide-react";
import type { PermissionRequirement } from "~/common/permissions/permission.utils";

type TabBarItem = {
  label: string;
  link: string;
  icon: LucideIcon;
  testId: string;
  accessRequirement?: PermissionRequirement;
  isHidden?: boolean;
  badgeCount?: number;
  isAccent?: boolean;
};

const MAX_BADGE_COUNT = 99;

/**
 * Bottom tab bar of the phone layout (below md), always on screen: the five most used
 * destinations. The full menu stays behind the top bar's menu toggle.
 */
export function MobileTabBar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { data: user } = useCurrentUser();
  const { permissions } = usePermissions({ required: [PERMISSIONS.ANNOUNCEMENT_READ] });

  const canViewAlerts = matchesRequirement(permissions, {
    anyOf: [PERMISSIONS.ANNOUNCEMENT_READ],
  });
  const { data: unreadAnnouncements } = useUnreadAnnouncementsCount({ enabled: canViewAlerts });

  if (!user || shouldHideTopbarAndSidebar(pathname)) return null;

  const items: TabBarItem[] = [
    {
      label: t("navigationSideBar.dashboardShort"),
      link: "/dashboard",
      icon: LayoutGrid,
      testId: NAVIGATION_HANDLES.TAB_BAR_DASHBOARD_LINK,
      accessRequirement: { anyOf: [PERMISSIONS.DASHBOARD_READ] },
    },
    {
      label: t("navigationSideBar.courses"),
      link: "/courses",
      icon: BookOpen,
      testId: NAVIGATION_HANDLES.TAB_BAR_COURSES_LINK,
      accessRequirement: {
        anyOf: [PERMISSIONS.COURSE_READ, PERMISSIONS.MANAGED_GROUP_RESULTS_READ],
      },
    },
    {
      label: t("navigationSideBar.aiAssistant"),
      link: "/assistant",
      icon: Sparkles,
      testId: NAVIGATION_HANDLES.TAB_BAR_ASSISTANT_LINK,
      accessRequirement: routeAccessConfig.assistant,
      isAccent: true,
    },
    {
      label: t("navigationSideBar.alerts"),
      link: "/notifications",
      icon: Bell,
      testId: NAVIGATION_HANDLES.TAB_BAR_ALERTS_LINK,
      isHidden: !canViewAlerts,
      badgeCount: unreadAnnouncements?.unreadCount ?? 0,
    },
    {
      label: t("navigationSideBar.profile"),
      link: `/profile/${user.id}`,
      icon: User,
      testId: NAVIGATION_HANDLES.TAB_BAR_PROFILE_LINK,
      isHidden: Boolean(user.isSupportMode),
    },
  ];

  const visibleItems = items.filter(
    (item) => !item.isHidden && matchesRequirement(permissions, item.accessRequirement),
  );

  if (!visibleItems.length) return null;

  return (
    <nav
      aria-label={t("navigationSideBar.ariaLabels.tabBar")}
      data-testid={NAVIGATION_HANDLES.TAB_BAR}
      // The open menu drawer makes the bar inert.
      data-mobile-tab-bar
      className={cn(
        "fixed inset-x-mds-8 bottom-[calc(var(--mds-space-8)+env(safe-area-inset-bottom))] z-30 h-mds-64 md:hidden",
        "rounded-2xl border border-mds-border px-mds-4 shadow-mds-drop backdrop-blur-mds-hero",
        "bg-[color-mix(in_srgb,var(--mds-color-bg-surface)_92%,transparent)]",
      )}
    >
      <ul className="flex h-full">
        {visibleItems.map(({ label, link, icon: TabIcon, testId, badgeCount, isAccent }) => (
          <li key={link} className="min-w-0 flex-1">
            <NavLink
              to={link}
              data-testid={testId}
              className={({ isActive }) =>
                cn(
                  "group flex h-full min-w-0 flex-col items-center justify-center gap-y-mds-4 rounded-mds-highlight",
                  "font-mds-text text-mds-button-sm font-semibold leading-tight text-mds-text-muted",
                  "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-mds-focus-outline",
                  { "text-mds-text": isActive },
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      "relative grid h-mds-24 w-mds-48 place-items-center rounded-mds-control transition-colors duration-mds-control ease-mds-out",
                      {
                        "bg-primary-100 text-primary-700": isActive,
                        "text-primary-500": isAccent && !isActive,
                      },
                    )}
                  >
                    <TabIcon
                      aria-hidden="true"
                      strokeWidth={NAVIGATION_ICON_STROKE_WIDTH}
                      className="size-mds-icon-md"
                    />
                    {Boolean(badgeCount) && (
                      <span
                        data-testid={NAVIGATION_HANDLES.TAB_BAR_ALERTS_BADGE}
                        className="absolute -top-mds-4 right-mds-4 min-w-mds-16 rounded-full bg-error-500 px-mds-4 text-center text-mds-button-sm font-semibold leading-4 text-white"
                      >
                        {Math.min(badgeCount ?? 0, MAX_BADGE_COUNT)}
                      </span>
                    )}
                  </span>
                  <span className="max-w-full truncate">{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
