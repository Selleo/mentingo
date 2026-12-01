import { PERMISSIONS } from "@repo/shared";
import { ChevronDown } from "lucide-react";
import { startTransition, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLogoutUser } from "~/api/mutations";
import { useCurrentUser } from "~/api/queries";
import { Icon } from "~/components/Icon";
import { Separator } from "~/components/ui/separator";
import { usePermissions } from "~/hooks/usePermissions";
import { getPrimarySystemRoleLabel } from "~/utils/getSystemRoleLabel";

import { NAVIGATION_HANDLES } from "../../../e2e/data/navigation/handles";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { UserAvatar } from "../UserProfile/UserAvatar";

import { NavigationMenuItemLink } from "./NavigationMenuItemLink";

type AccountMenuProps = {
  hasConfigurationIssues?: boolean;
};

/**
 * Top bar account menu: avatar, name and role, with profile, activity logs, settings and logout.
 * Provider information and help live in the "?" menu next to it.
 */
export function AccountMenu({ hasConfigurationIssues }: AccountMenuProps) {
  const [isOpen, setIsOpen] = useState(false);

  const { t } = useTranslation();
  const { mutate: logout } = useLogoutUser();
  const { data: user } = useCurrentUser();
  const { hasAccess: canViewActivityLogs } = usePermissions({
    required: [PERMISSIONS.ACTIVITY_LOG_READ],
  });

  const userName = `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim();
  const roleLabel = getPrimarySystemRoleLabel(user?.roleSlugs ?? [], t);

  const closeMenu = () => setIsOpen(false);

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger
        data-testid={NAVIGATION_HANDLES.PROFILE_FOOTER}
        className="relative flex h-11 min-w-0 items-center gap-mds-8 rounded-mds-highlight border border-transparent pl-mds-4 pr-mds-8 transition-colors hover:border-mds-border hover:bg-mds-bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] data-[state=open]:border-mds-border data-[state=open]:bg-mds-bg-surface"
      >
        <span className="relative shrink-0">
          <UserAvatar
            userName={userName}
            profilePictureUrl={user?.profilePictureUrl}
            className="size-8"
          />
          {/* Configuration issues to look at in Settings: the app error red with a page-colour ring. */}
          {hasConfigurationIssues && (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-mds-bg-page bg-error-500"
            />
          )}
        </span>
        <span className="flex min-w-0 flex-col text-left">
          <span className="truncate text-mds-body-sm font-semibold leading-tight text-mds-text">
            {userName}
          </span>
          {roleLabel && (
            <span className="truncate text-xs leading-tight text-mds-text-muted">{roleLabel}</span>
          )}
        </span>
        <ChevronDown className="size-mds-icon-sm shrink-0 text-mds-text-muted" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side="bottom"
        sideOffset={8}
        className="w-80 rounded-2xl border-neutral-200 bg-white p-1 shadow-mds-beautiful"
      >
        <div className="flex flex-col gap-2 p-1">
          {!user?.isSupportMode && (
            <DropdownMenuItem asChild onClick={closeMenu}>
              <NavigationMenuItemLink
                item={{
                  iconName: "User",
                  label: t("navigationSideBar.profile"),
                  link: `/profile/${user?.id}`,
                  testId: NAVIGATION_HANDLES.PROFILE_LINK,
                }}
              />
            </DropdownMenuItem>
          )}

          {canViewActivityLogs && (
            <DropdownMenuItem asChild onClick={closeMenu}>
              <NavigationMenuItemLink
                item={{
                  iconName: "Timeline",
                  label: t("navigationSideBar.activityLogs"),
                  link: "/admin/activity-logs",
                  testId: NAVIGATION_HANDLES.ACTIVITY_LOGS_LINK,
                }}
              />
            </DropdownMenuItem>
          )}

          <DropdownMenuItem asChild onClick={closeMenu}>
            <NavigationMenuItemLink
              item={{
                iconName: "Settings",
                label: t("navigationSideBar.settings"),
                link: "/settings",
                testId: NAVIGATION_HANDLES.SETTINGS_LINK,
              }}
            >
              {hasConfigurationIssues && (
                <span className="absolute right-2 top-2 size-2 rounded-full bg-error-500" />
              )}
            </NavigationMenuItemLink>
          </DropdownMenuItem>

          <Separator className="my-1 bg-neutral-200" />

          <DropdownMenuItem
            data-testid={NAVIGATION_HANDLES.LOGOUT}
            onClick={() => {
              startTransition(() => {
                logout();
              });
            }}
          >
            <div className="flex cursor-pointer items-center gap-x-3 rounded-lg px-4 py-3.5 hover:outline hover:outline-1 hover:outline-primary-200 2xl:p-2 2xl:hover:bg-primary-50 body-sm-md">
              <Icon name="Logout" className="size-6" />
              <span className="line-clamp-1 truncate whitespace-nowrap">
                {t("navigationSideBar.logout")}
              </span>
            </div>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
