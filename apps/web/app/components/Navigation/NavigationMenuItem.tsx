import { Link, matchPath, useLocation } from "@remix-run/react";

import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";

import { NavigationIcon } from "./NavigationIcon";
import { navigationItemClassName, navigationItemIconClassName } from "./navigationStyles";

import type { Dispatch, SetStateAction } from "react";
import type { MenuItemType } from "~/config/navigationConfig";

type NavigationMenuItemProps = {
  item: MenuItemType;
  setIsMobileNavOpen: Dispatch<SetStateAction<boolean>>;
  className?: string;
  showBadge?: boolean;
  showLabel?: boolean;
  showTooltip?: boolean;
};

export function NavigationMenuItem({
  item,
  setIsMobileNavOpen,
  className,
  showBadge,
  showLabel = true,
  showTooltip = false,
}: NavigationMenuItemProps) {
  const { pathname } = useLocation();
  const isActive = [item.link, ...(item.activePaths ?? [])].some((path) =>
    matchPath({ path, end: false }, pathname),
  );

  return (
    <li key={item.label} className={className}>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A wrapper, so the tooltip trigger and the link keep separate props. */}
          <div className="w-full">
            <Link
              data-testid={item.testId}
              to={item.link}
              onClick={() => setIsMobileNavOpen(false)}
              aria-current={isActive ? "page" : undefined}
              className={navigationItemClassName({ isActive, isCompact: !showLabel })}
            >
              <NavigationIcon
                name={item.iconName}
                className={navigationItemIconClassName(isActive)}
                showBadge={showBadge}
              />
              <span
                className={cn("line-clamp-1 overflow-hidden truncate whitespace-nowrap", {
                  "sr-only": !showLabel,
                })}
              >
                {item.label}
              </span>
            </Link>
          </div>
        </TooltipTrigger>
        <TooltipContent
          side="right"
          className={cn("bg-neutral-950 text-white", {
            hidden: !showTooltip,
          })}
        >
          {item.label}
        </TooltipContent>
      </Tooltip>
    </li>
  );
}
