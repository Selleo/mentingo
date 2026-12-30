import { PERMISSIONS } from "@repo/shared";
import { useRef, useState } from "react";

import { AccountMenu } from "~/components/Navigation/AccountMenu";
import { MobileMenuToggle } from "~/components/Navigation/MobileMenuToggle";
import { NavigationGlobalSearchWrapper } from "~/components/Navigation/NavigationGlobalSearchWrapper";
import { useHasConfigurationIssues } from "~/components/Navigation/useHasConfigurationIssues";
import { useDocumentTitle } from "~/hooks/useDocumentTitle";
import { useMediaQuery } from "~/hooks/useMediaQuery";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";
import { NotificationsBell } from "~/modules/Notifications/components";
import { HelpdeskLauncher } from "~/modules/SelfOnboarding/SelfOnboardingLauncher";
import { getPageNameFromTitle } from "~/utils/setPageTitle";

import { useBreadcrumbsStore } from "./breadcrumbsStore";
import { HelpMenu } from "./HelpMenu";
import { TopBarBackHeader } from "./TopBarBackHeader";
import { TopBarBreadcrumbs } from "./TopBarBreadcrumbs";

import type { TopBarBreadcrumb } from "./TopBar.types";

// Matches the sidebar breakpoint: below it the bar is the app's only header and holds the menu
// toggle; the search shrinks to a button.
const DESKTOP_MEDIA_QUERY = "(min-width: 1440px)";
// Phones (below md) reach alerts and the account from the bottom tab bar and help from the drawer,
// so the bar keeps help, notifications and the account menu only from md up.
const TABLET_MEDIA_QUERY = "(min-width: 768px)";

/**
 * Sticky bar at the top of every logged-in page: breadcrumbs on the left; search, the help menu,
 * notifications and the account menu on the right. Built from design system tokens; the design
 * system has no app top bar component yet.
 */
export function TopBar() {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const isTabletOrWider = useMediaQuery(TABLET_MEDIA_QUERY);

  const pageBreadcrumbs = useBreadcrumbsStore((state) => state.breadcrumbs);
  const backHeader = useBreadcrumbsStore((state) => state.backHeader);
  const documentTitle = useDocumentTitle();
  const hasConfigurationIssues = useHasConfigurationIssues();
  const { hasAccess: canViewAnnouncements } = usePermissions({
    required: [PERMISSIONS.ANNOUNCEMENT_READ],
  });

  const [isHelpdeskOpen, setIsHelpdeskOpen] = useState(false);
  const helpdeskReturnFocusRef = useRef<HTMLButtonElement | null>(null);

  const openHelpdesk = (returnFocusTarget: HTMLButtonElement | null) => {
    helpdeskReturnFocusRef.current = returnFocusTarget;
    setIsHelpdeskOpen(true);
  };

  const pageName = getPageNameFromTitle(documentTitle);
  const fallbackBreadcrumbs: TopBarBreadcrumb[] = pageName ? [{ title: pageName, href: "" }] : [];
  const breadcrumbs = pageBreadcrumbs.length ? pageBreadcrumbs : fallbackBreadcrumbs;

  // z-40 keeps the bar above page sections that use z-30 (e.g. the courses hero); dialogs and
  // popovers (z-50) still open above it. Height is --top-bar-height (index.css).
  return (
    <header className="sticky top-0 z-40 flex h-[var(--top-bar-height)] shrink-0 items-center justify-between gap-mds-16 border-b border-mds-border bg-[color-mix(in_srgb,var(--mds-color-bg-page)_85%,transparent)] px-mds-16 backdrop-blur-mds-pill md:px-mds-24 2xl:px-mds-32">
      <div className="flex min-w-0 items-center gap-mds-12">
        {/* Pages with a back header (lessons) leave through the back button, so no menu toggle. */}
        {!isDesktop && !backHeader && (
          <MobileMenuToggle hasConfigurationIssues={hasConfigurationIssues} />
        )}
        {backHeader ? (
          <TopBarBackHeader backHeader={backHeader} />
        ) : (
          <TopBarBreadcrumbs breadcrumbs={breadcrumbs} />
        )}
      </div>

      <div className="flex shrink-0 items-center gap-mds-8">
        {/* Lesson pages (back header) keep the bar focused on the course: no global search. */}
        {!backHeader && (
          <NavigationGlobalSearchWrapper
            containerClassName={cn("shrink-0", { "w-80": isDesktop })}
          />
        )}

        {isTabletOrWider && (
          <>
            <HelpMenu isHelpdeskOpen={isHelpdeskOpen} onOpenHelpdesk={openHelpdesk} />

            {canViewAnnouncements && <NotificationsBell />}

            <AccountMenu hasConfigurationIssues={hasConfigurationIssues} />

            <HelpdeskLauncher
              open={isHelpdeskOpen}
              onOpenChange={setIsHelpdeskOpen}
              onRestoreFocus={() => helpdeskReturnFocusRef.current?.focus()}
              // The drawer closes its menu here; next to the top bar there is nothing to close.
              onAskAssistant={() => undefined}
            />
          </>
        )}
      </div>
    </header>
  );
}
