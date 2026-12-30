import { ChevronDown } from "lucide-react";
import { useId } from "react";

import { cn } from "~/lib/utils";

import { NavigationMenuItem } from "./NavigationMenuItem";
import {
  navigationCompactDividerClassName,
  navigationSectionLabelClassName,
} from "./navigationStyles";
import { useNavigationStore } from "./stores/navigationStore";

import type { Dispatch, SetStateAction } from "react";
import type { MenuItemType } from "~/config/navigationConfig";
import type { IconName } from "~/types/shared";

interface ExpandableNavigationMenuProps {
  items: MenuItemType[];
  setIsMobileNavOpen: Dispatch<SetStateAction<boolean>>;
  expandableLabel?: string;
  expandableIcon: IconName;
  isExpandable: boolean;
  testId?: string;
  showNavigationLabels: boolean;
  shouldShowTooltips: boolean;
  isSidebarCollapsed: boolean;
}

/**
 * A named sidebar section. With labels it is an accordion under its section name; in the
 * collapsed (icon-only) sidebar a divider replaces the name and every item stays visible.
 */
export const ExpandableNavigationMenu = ({
  items,
  setIsMobileNavOpen,
  expandableLabel,
  expandableIcon,
  testId,
  showNavigationLabels,
  shouldShowTooltips,
}: ExpandableNavigationMenuProps) => {
  const menuId = useId();
  const collapsedSections = useNavigationStore((state) => state.collapsedSections);
  const setCollapsedSections = useNavigationStore((state) => state.setCollapsedSections);

  // Sections are remembered by their icon, which stays stable across languages.
  const isExpanded = !collapsedSections.includes(expandableIcon);

  const toggleExpanded = () => {
    setCollapsedSections(
      isExpanded
        ? [...collapsedSections, expandableIcon]
        : collapsedSections.filter((section) => section !== expandableIcon),
    );
  };

  // A section whose items the user cannot open is left out entirely.
  if (!items.length) return null;

  const renderItems = () =>
    items.map((item) => (
      <NavigationMenuItem
        key={item.label}
        item={item}
        setIsMobileNavOpen={setIsMobileNavOpen}
        showLabel={showNavigationLabels}
        showTooltip={shouldShowTooltips}
      />
    ));

  if (!showNavigationLabels) {
    return (
      <div data-navigation-section>
        <div aria-hidden="true" className={navigationCompactDividerClassName} />
        <menu aria-label={expandableLabel} className="flex flex-col gap-y-mds-4">
          {renderItems()}
        </menu>
      </div>
    );
  }

  return (
    <div data-navigation-section>
      <button
        type="button"
        data-testid={testId}
        aria-expanded={isExpanded}
        aria-controls={menuId}
        onClick={toggleExpanded}
        className={navigationSectionLabelClassName}
      >
        <span className="truncate">{expandableLabel}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-mds-icon-sm shrink-0 transition-transform duration-mds-control ease-mds-out",
            { "-rotate-90": !isExpanded },
          )}
        />
      </button>
      <menu
        id={menuId}
        hidden={!isExpanded}
        // The flex class would otherwise override the hidden attribute.
        className={cn("flex flex-col gap-y-mds-4", { hidden: !isExpanded })}
      >
        {renderItems()}
      </menu>
    </div>
  );
};
