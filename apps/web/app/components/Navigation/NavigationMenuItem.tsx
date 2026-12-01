import { NavLink } from "@remix-run/react";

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
  return (
    <li key={item.label} className={className}>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A wrapper, not asChild on NavLink: Slot can't merge NavLink's function className. */}
          <div className="w-full">
            <NavLink
              data-testid={item.testId}
              to={item.link}
              onClick={() => setIsMobileNavOpen(false)}
              className={({ isActive }) =>
                navigationItemClassName({ isActive, isCompact: !showLabel })
              }
            >
              {({ isActive }) => (
                <>
                  <NavigationIcon
                    name={item.iconName}
                    className={navigationItemIconClassName(isActive)}
                  />
                  <span
                    className={cn(
                      "line-clamp-1 overflow-hidden truncate whitespace-nowrap capitalize",
                      {
                        "sr-only": !showLabel,
                      },
                    )}
                  >
                    {item.label}
                  </span>
                  {showBadge && (
                    <span className="absolute right-2 top-2 size-2 rounded-full bg-red-500" />
                  )}
                </>
              )}
            </NavLink>
          </div>
        </TooltipTrigger>
        <TooltipContent
          side="right"
          className={cn("bg-neutral-950 capitalize text-white", {
            hidden: !showTooltip,
          })}
        >
          {item.label}
        </TooltipContent>
      </Tooltip>
    </li>
  );
}
