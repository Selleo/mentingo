import { PERMISSIONS } from "@repo/shared";
import { useRef, useState } from "react";

import { AccountMenu } from "~/components/Navigation/AccountMenu";
import { MobileMenuToggle } from "~/components/Navigation/MobileMenuToggle";
import { NavigationGlobalSearchWrapper } from "~/components/Navigation/NavigationGlobalSearchWrapper";
import { useHasConfigurationIssues } from "~/components/Navigation/useHasConfigurationIssues";
import { useDocumentTitle } from "~/hooks/useDocumentTitle";
import { useMediaQuery } from "~/hooks/useMediaQuery";
import { usePermissions } from "~/hooks/usePermissions";
import { NotificationsBell } from "~/modules/Notifications/components";
import { HelpdeskLauncher } from "~/modules/SelfOnboarding/SelfOnboardingLauncher";
import { getPageNameFromTitle } from "~/utils/setPageTitle";

import { useBreadcrumbsStore } from "./breadcrumbsStore";
import { HelpMenu } from "./HelpMenu";
import { TopBarBreadcrumbs } from "./TopBarBreadcrumbs";

import type { TopBarBreadcrumb } from "./TopBar.types";

// Matches the sidebar breakpoint: below it the bar is the app's only header, with the menu
// toggle and search; help, notifications and the account items live in the menu drawer.
const DESKTOP_MEDIA_QUERY = "(min-width: 1440px)";

/**
 * Sticky bar at the top of every logged-in page: breadcrumbs on the left; search, the help menu,
 * notifications and the account menu on the right. Built from design system tokens; the design
 * system has no app top bar component yet.
 */
export function TopBar() {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);

  const pageBreadcrumbs = useBreadcrumbsStore((state) => state.breadcrumbs);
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
  // popovers (z-50) still open above it. Height is 52px: the design system has no token for it.
  return (
    <header className="sticky top-0 z-40 flex h-[52px] shrink-0 items-center justify-between gap-mds-16 border-b border-mds-border bg-[color-mix(in_srgb,var(--mds-color-bg-page)_86%,transparent)] px-mds-16 backdrop-blur-[var(--mds-blur-hero)] md:px-mds-24 2xl:px-mds-32">
      <div className="flex min-w-0 items-center gap-mds-12">
        {!isDesktop && <MobileMenuToggle hasConfigurationIssues={hasConfigurationIssues} />}
        <TopBarBreadcrumbs breadcrumbs={breadcrumbs} />
      </div>

      {!isDesktop && <NavigationGlobalSearchWrapper containerClassName="shrink-0" />}

      {isDesktop && (
        <div className="flex shrink-0 items-center gap-mds-8">
          <NavigationGlobalSearchWrapper containerClassName="w-80" />

          <HelpMenu isHelpdeskOpen={isHelpdeskOpen} onOpenHelpdesk={openHelpdesk} />

          {canViewAnnouncements && <NotificationsBell />}

          <AccountMenu hasConfigurationIssues={hasConfigurationIssues} />

          <HelpdeskLauncher
            open={isHelpdeskOpen}
            onOpenChange={setIsHelpdeskOpen}
            onRestoreFocus={() => helpdeskReturnFocusRef.current?.focus()}
            // The mobile footer closes its menu here; on desktop there is nothing else to close.
            onAskAssistant={() => undefined}
          />
        </div>
      )}
    </header>
  );
}
