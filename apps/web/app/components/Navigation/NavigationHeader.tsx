import { Link } from "@remix-run/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

import { PlatformLogo } from "../PlatformLogo";

import { NAVIGATION_ICON_STROKE_WIDTH } from "./NavigationIcon";

type NavigationHeaderProps = {
  is2xlBreakpoint: boolean;
  isSidebarCollapsed: boolean;
  onClose: () => void;
};

/**
 * Logo row of the sidebar. Below 2xl the sidebar is a drawer, so the row also holds its close
 * button; the menu toggle and search live in the top bar.
 */
export function NavigationHeader({
  is2xlBreakpoint,
  isSidebarCollapsed,
  onClose,
}: NavigationHeaderProps) {
  const { t } = useTranslation();

  return (
    <div
      className={cn("flex w-full shrink-0 items-center justify-between px-mds-8", {
        "justify-center": isSidebarCollapsed,
      })}
    >
      <Link to="/" aria-label={t("a11y.goToHomepage")}>
        {isSidebarCollapsed ? (
          <PlatformLogo variant="signet" className="size-8" alt="" />
        ) : (
          <PlatformLogo variant="full" className="h-8 w-auto max-w-full" alt="" />
        )}
      </Link>

      {!is2xlBreakpoint && (
        <button
          type="button"
          onClick={onClose}
          aria-label={t("navigationSideBar.close")}
          className="grid size-mds-40 place-items-center rounded-mds-highlight text-mds-text-secondary transition-colors duration-mds-control ease-mds-out hover:bg-mds-bg-page hover:text-mds-text focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-mds-focus-outline"
        >
          <X
            aria-hidden="true"
            strokeWidth={NAVIGATION_ICON_STROKE_WIDTH}
            className="size-mds-icon-md"
          />
        </button>
      )}
    </div>
  );
}
