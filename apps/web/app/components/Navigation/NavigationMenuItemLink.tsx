import { NavLink, type NavLinkProps } from "@remix-run/react";
import { forwardRef, type ReactNode } from "react";

import { cn } from "~/lib/utils";

import { NavigationIcon } from "./NavigationIcon";
import { navigationItemClassName, navigationItemIconClassName } from "./navigationStyles";

import type { LeafMenuItem } from "~/config/navigationConfig";

// Extra props come from Radix `asChild` (e.g. DropdownMenuItem), which makes the link the menu item.
type NavigationMenuItemLinkProps = Omit<NavLinkProps, "to" | "className" | "children"> & {
  item: LeafMenuItem;
  className?: string;
  children?: ReactNode;
  showBadge?: boolean;
};

export const NavigationMenuItemLink = forwardRef<HTMLAnchorElement, NavigationMenuItemLinkProps>(
  ({ item, className, children, showBadge = false, ...props }, ref) => {
    return (
      <NavLink
        {...props}
        ref={ref}
        data-testid={item.testId}
        to={item.link}
        className={({ isActive }) => cn(navigationItemClassName({ isActive }), className)}
      >
        {({ isActive }) => (
          <>
            <NavigationIcon
              name={item.iconName}
              className={navigationItemIconClassName(isActive)}
              showBadge={showBadge}
            />
            <span className="line-clamp-1 overflow-hidden truncate whitespace-nowrap capitalize">
              {item.label}
            </span>
            {children}
          </>
        )}
      </NavLink>
    );
  },
);

NavigationMenuItemLink.displayName = "NavigationMenuItemLink";
