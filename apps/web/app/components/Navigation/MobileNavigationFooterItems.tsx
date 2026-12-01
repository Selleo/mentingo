import { CircleHelp } from "lucide-react";
import { startTransition } from "react";
import { useTranslation } from "react-i18next";

import { useLogoutUser } from "~/api/mutations";
import { cn } from "~/lib/utils";

import { NAVIGATION_HANDLES } from "../../../e2e/data/navigation/handles";
import { Separator } from "../ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";

import { NavigationIcon } from "./NavigationIcon";
import { NavigationMenuItem } from "./NavigationMenuItem";
import { navigationItemClassName, navigationItemIconClassName } from "./navigationStyles";

interface MobileNavigationFooterItemsProps {
  userId?: string;
  isSupportMode?: boolean;
  setIsMobileNavOpen: React.Dispatch<React.SetStateAction<boolean>>;
  showLabelsOn2xl?: boolean;
  hasConfigurationIssues?: boolean;
  canViewActivityLogs?: boolean;
  onOpenHelp: (trigger: HTMLButtonElement) => void;
}

export const MobileNavigationFooterItems = ({
  userId,
  isSupportMode,
  setIsMobileNavOpen,
  showLabelsOn2xl,
  hasConfigurationIssues,
  canViewActivityLogs,
  onOpenHelp,
}: MobileNavigationFooterItemsProps) => {
  const { t } = useTranslation();

  const { mutate: logout } = useLogoutUser();

  return (
    <>
      <li className="col-span-4 md:col-span-8 2xl:hidden">
        <button
          type="button"
          onClick={(event) => onOpenHelp(event.currentTarget)}
          className={navigationItemClassName({})}
        >
          <CircleHelp className={navigationItemIconClassName()} aria-hidden />
          <span>{t("helpdesk.title")}</span>
        </button>
      </li>

      {canViewActivityLogs && (
        <NavigationMenuItem
          className="col-span-4 md:col-span-8 2xl:hidden"
          item={{
            iconName: "Timeline",
            label: t("navigationSideBar.activityLogs"),
            link: "/admin/activity-logs",
            testId: NAVIGATION_HANDLES.ACTIVITY_LOGS_LINK,
          }}
          setIsMobileNavOpen={setIsMobileNavOpen}
        />
      )}

      <NavigationMenuItem
        className="col-span-4 md:col-span-8 2xl:hidden"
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
          className="col-span-4 max-md:hidden md:col-span-8 2xl:hidden"
          item={{
            label: t("navigationSideBar.profile"),
            link: `/profile/${userId}`,
            iconName: "User",
          }}
          setIsMobileNavOpen={setIsMobileNavOpen}
        />
      )}

      <NavigationMenuItem
        className="col-span-4 md:col-span-8 2xl:hidden"
        item={{
          iconName: "Settings",
          label: t("navigationSideBar.settings"),
          link: "/settings",
        }}
        setIsMobileNavOpen={setIsMobileNavOpen}
        showBadge={hasConfigurationIssues}
      />

      <li className="hidden 2xl:block">
        <Separator className="bg-neutral-200 2xl:h-px" />
      </li>

      <li className="col-span-4 md:col-span-8 2xl:hidden">
        <Tooltip>
          <TooltipTrigger asChild>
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
              <span
                className={cn(
                  "line-clamp-1 truncate whitespace-nowrap 2xl:sr-only 3xl:not-sr-only",
                  {
                    "2xl:not-sr-only": showLabelsOn2xl,
                  },
                )}
              >
                {t("navigationSideBar.logout")}
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent
            side="right"
            className="hidden 2xl:block 2xl:bg-neutral-950 2xl:capitalize 2xl:text-white 3xl:hidden"
          >
            {t("navigationSideBar.logout")}
          </TooltipContent>
        </Tooltip>
      </li>
    </>
  );
};
