import { ChevronDown, CircleHelp } from "lucide-react";
import { startTransition, useId } from "react";
import { useTranslation } from "react-i18next";

import { useLogoutUser } from "~/api/mutations";
import { cn } from "~/lib/utils";

import { NavigationIcon } from "./NavigationIcon";
import { NavigationMenuItem } from "./NavigationMenuItem";
import {
  navigationItemClassName,
  navigationItemIconClassName,
  navigationSectionLabelClassName,
} from "./navigationStyles";
import { useNavigationStore } from "./stores/navigationStore";

interface MobileNavigationFooterItemsProps {
  userId?: string;
  isSupportMode?: boolean;
  setIsMobileNavOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hasConfigurationIssues?: boolean;
  onOpenHelp: (trigger: HTMLButtonElement) => void;
}

// Remembered with the sidebar sections, which are keyed by their icon name.
const ACCOUNT_SECTION_KEY = "Account";

/**
 * The drawer's "Account" section (help, provider information, profile, settings and logout),
 * collapsible like the other sidebar sections. At 2xl these items live in the top bar.
 */
export const MobileNavigationFooterItems = ({
  userId,
  isSupportMode,
  setIsMobileNavOpen,
  hasConfigurationIssues,
  onOpenHelp,
}: MobileNavigationFooterItemsProps) => {
  const { t } = useTranslation();
  const sectionId = useId();

  const { mutate: logout } = useLogoutUser();

  const expandedMenus = useNavigationStore((state) => state.expandedMenus);
  const setExpandedMenus = useNavigationStore((state) => state.setExpandedMenus);
  const isExpanded = expandedMenus.includes(ACCOUNT_SECTION_KEY);

  const toggleExpanded = () =>
    setExpandedMenus(
      isExpanded
        ? expandedMenus.filter((menu) => menu !== ACCOUNT_SECTION_KEY)
        : [...expandedMenus, ACCOUNT_SECTION_KEY],
    );

  const itemClassName = cn("col-span-4 md:col-span-8 2xl:hidden", { hidden: !isExpanded });

  return (
    <>
      <li className="col-span-4 md:col-span-8 2xl:hidden">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={sectionId}
          onClick={toggleExpanded}
          className={navigationSectionLabelClassName}
        >
          <span className="truncate">{t("navigationSideBar.account")}</span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-mds-icon-sm shrink-0 transition-transform duration-mds-control ease-mds-out",
              { "-rotate-90": !isExpanded },
            )}
          />
        </button>
      </li>

      <li id={sectionId} className={itemClassName}>
        <button
          type="button"
          onClick={(event) => onOpenHelp(event.currentTarget)}
          className={navigationItemClassName({})}
        >
          <CircleHelp className={navigationItemIconClassName()} aria-hidden />
          <span>{t("helpdesk.title")}</span>
        </button>
      </li>

      <NavigationMenuItem
        className={itemClassName}
        item={{
          iconName: "Info",
          label: t("navigationSideBar.providerInformation"),
          link: "/provider-information",
        }}
        setIsMobileNavOpen={setIsMobileNavOpen}
      />

      {!isSupportMode && (
        <NavigationMenuItem
          // Phones reach the profile from the bottom tab bar.
          className={cn(itemClassName, "max-md:hidden")}
          item={{
            label: t("navigationSideBar.profile"),
            link: `/profile/${userId}`,
            iconName: "User",
          }}
          setIsMobileNavOpen={setIsMobileNavOpen}
        />
      )}

      <NavigationMenuItem
        className={itemClassName}
        item={{
          iconName: "Settings",
          label: t("navigationSideBar.settings"),
          link: "/settings",
        }}
        setIsMobileNavOpen={setIsMobileNavOpen}
        showBadge={hasConfigurationIssues}
      />

      <li className={itemClassName}>
        <button
          type="button"
          onClick={() => {
            startTransition(() => {
              logout();
            });
          }}
          className={navigationItemClassName({})}
        >
          <NavigationIcon name="Logout" className={navigationItemIconClassName()} />
          <span className="line-clamp-1 truncate whitespace-nowrap">
            {t("navigationSideBar.logout")}
          </span>
        </button>
      </li>
    </>
  );
};
