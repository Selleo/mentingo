import { Menu } from "lucide-react";
import { useTranslation } from "react-i18next";

import { NAVIGATION_ICON_STROKE_WIDTH } from "./NavigationIcon";
import { useNavigationStore } from "./stores/navigationStore";

type MobileMenuToggleProps = {
  hasConfigurationIssues?: boolean;
};

/** Top bar button that opens the menu drawer below the 2xl breakpoint. */
export function MobileMenuToggle({ hasConfigurationIssues }: MobileMenuToggleProps) {
  const { t } = useTranslation();
  const isMobileNavOpen = useNavigationStore((state) => state.isMobileNavOpen);
  const setIsMobileNavOpen = useNavigationStore((state) => state.setIsMobileNavOpen);

  return (
    <button
      type="button"
      // The drawer returns focus here when it closes.
      data-mobile-menu-toggle
      aria-label={t("navigationSideBar.menu")}
      aria-expanded={isMobileNavOpen}
      onClick={() => setIsMobileNavOpen((isOpen) => !isOpen)}
      className="relative grid size-mds-40 shrink-0 place-items-center rounded-mds-highlight border border-mds-border bg-mds-bg-surface text-mds-text-secondary transition-colors duration-mds-control ease-mds-out hover:text-mds-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mds-focus-outline 2xl:hidden"
    >
      {hasConfigurationIssues && (
        <span className="absolute right-mds-4 top-mds-4 size-2 rounded-full bg-error-500" />
      )}
      <Menu
        aria-hidden="true"
        strokeWidth={NAVIGATION_ICON_STROKE_WIDTH}
        className="size-mds-icon-md"
      />
    </button>
  );
}
