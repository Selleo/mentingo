import { ChevronDown, PersonStanding } from "lucide-react";
import { startTransition, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLogoutUser } from "~/api/mutations";
import { useCurrentUser } from "~/api/queries";
import { Separator } from "~/components/ui/separator";
import { cn } from "~/lib/utils";
import { AccessibilitySettingsPopover } from "~/modules/Accessibility/AccessibilitySettingsPopover";
import { getPrimarySystemRoleLabel } from "~/utils/getSystemRoleLabel";

import { ACCESSIBILITY_PANEL_HANDLES } from "../../../e2e/data/accessibility/handles";
import { NAVIGATION_HANDLES } from "../../../e2e/data/navigation/handles";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { UserAvatar } from "../UserProfile/UserAvatar";

import { NavigationIcon } from "./NavigationIcon";
import { NavigationMenuItemLink } from "./NavigationMenuItemLink";
import { navigationItemClassName, navigationItemIconClassName } from "./navigationStyles";

// Same look as the sidebar items. Radix focuses the item under the pointer and marks it with
// data-highlighted, so the background shows focus and the sidebar focus outline is dropped.
const MENU_ITEM_HIGHLIGHT_CLASS_NAME =
  "cursor-pointer outline-none focus-visible:outline-0 data-[highlighted]:bg-mds-bg-page data-[highlighted]:text-mds-text";
const MENU_ITEM_CLASS_NAME = cn(navigationItemClassName({}), MENU_ITEM_HIGHLIGHT_CLASS_NAME);

type AccountMenuProps = {
  hasConfigurationIssues?: boolean;
};

/**
 * Top bar account menu: avatar, name and role, with profile, accessibility settings, settings,
 * provider information and logout. Help lives in the "?" menu next to it.
 */
export function AccountMenu({ hasConfigurationIssues }: AccountMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isAccessibilityOpen, setIsAccessibilityOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const { t } = useTranslation();
  const { mutate: logout } = useLogoutUser();
  const { data: user } = useCurrentUser();

  const userName = `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim();
  const roleLabel = getPrimarySystemRoleLabel(user?.roleSlugs ?? [], t);

  const closeMenu = () => setIsOpen(false);

  return (
    <>
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger
          ref={triggerRef}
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
              <span className="truncate text-xs leading-tight text-mds-text-muted">
                {roleLabel}
              </span>
            )}
          </span>
          <ChevronDown className="size-mds-icon-sm shrink-0 text-mds-text-muted" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side="bottom"
          sideOffset={8}
          className="w-80 rounded-2xl border-mds-border bg-mds-bg-surface p-mds-8 shadow-xl"
          onCloseAutoFocus={(event) => {
            // The accessibility popover takes focus and returns it to the trigger when it closes.
            if (isAccessibilityOpen) event.preventDefault();
          }}
        >
          <div className="flex flex-col gap-y-mds-4">
            {!user?.isSupportMode && (
              <DropdownMenuItem asChild onClick={closeMenu}>
                <NavigationMenuItemLink
                  className={MENU_ITEM_HIGHLIGHT_CLASS_NAME}
                  item={{
                    iconName: "User",
                    label: t("navigationSideBar.profile"),
                    link: `/profile/${user?.id}`,
                    testId: NAVIGATION_HANDLES.PROFILE_LINK,
                  }}
                />
              </DropdownMenuItem>
            )}

            <DropdownMenuItem
              data-testid={ACCESSIBILITY_PANEL_HANDLES.DESKTOP_TRIGGER}
              className={MENU_ITEM_CLASS_NAME}
              onSelect={() => {
                closeMenu();
                setIsAccessibilityOpen(true);
              }}
            >
              <PersonStanding className={navigationItemIconClassName()} aria-hidden />
              <span>{t("accessibilitySettings.navigationLabel")}</span>
            </DropdownMenuItem>

            <DropdownMenuItem asChild onClick={closeMenu}>
              <NavigationMenuItemLink
                className={MENU_ITEM_HIGHLIGHT_CLASS_NAME}
                item={{
                  iconName: "Settings",
                  label: t("navigationSideBar.settings"),
                  link: "/settings",
                  testId: NAVIGATION_HANDLES.SETTINGS_LINK,
                }}
                showBadge={hasConfigurationIssues}
              />
            </DropdownMenuItem>

            <DropdownMenuItem asChild onClick={closeMenu}>
              <NavigationMenuItemLink
                className={MENU_ITEM_HIGHLIGHT_CLASS_NAME}
                item={{
                  iconName: "Info",
                  label: t("navigationSideBar.providerInformation"),
                  link: "/provider-information",
                  testId: NAVIGATION_HANDLES.PROVIDER_INFORMATION_LINK,
                }}
              />
            </DropdownMenuItem>

            <Separator className="my-mds-4 bg-mds-border" />

            <DropdownMenuItem
              data-testid={NAVIGATION_HANDLES.LOGOUT}
              className={MENU_ITEM_CLASS_NAME}
              onClick={() => {
                startTransition(() => {
                  logout();
                });
              }}
            >
              <NavigationIcon name="Logout" className={navigationItemIconClassName()} />
              <span className="line-clamp-1 truncate whitespace-nowrap">
                {t("navigationSideBar.logout")}
              </span>
            </DropdownMenuItem>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      <AccessibilitySettingsPopover
        open={isAccessibilityOpen}
        onOpenChange={setIsAccessibilityOpen}
        onClosed={() => triggerRef.current?.focus()}
        side="bottom"
        align="end"
        sideOffset={8}
        anchorRef={triggerRef}
      />
    </>
  );
}
