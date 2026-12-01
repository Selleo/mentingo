import { useLocation } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { useCompetenciesConfiguration } from "~/api/queries/useCompetenciesConfiguration";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { useLearningPaths } from "~/api/queries/useLearningPaths";
import { usePhishingConfiguration } from "~/api/queries/usePhishingConfiguration";
import { useStripeConfigured } from "~/api/queries/useStripeConfigured";
import { matchesRequirement } from "~/common/permissions/permission.utils";
import { Icon } from "~/components/Icon";
import { TooltipProvider } from "~/components/ui/tooltip";
import { getNavigationConfig, mapNavigationItems } from "~/config/navigationConfig";
import { routeAccessConfig } from "~/config/routeAccessConfig";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";
import { shouldHideTopbarAndSidebar } from "~/modules/Admin/Admin.layout";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { areLeaderboardsEnabled } from "~/modules/Gamification/Leaderboard/leaderboard.utils";

import { NavigationFooter } from "./NavigationFooter";
import { NavigationHeader } from "./NavigationHeader";
import { NavigationMenu } from "./NavigationMenu";
import { navigationItemClassName, navigationItemIconClassName } from "./navigationStyles";
import { useNavigationStore } from "./stores/navigationStore";
import { useHasConfigurationIssues } from "./useHasConfigurationIssues";
import { useMobileNavigation } from "./useMobileNavigation";

import type { LeafMenuItem, NavigationGroups } from "~/config/navigationConfig";

type DashboardNavigationProps = { menuItems?: NavigationGroups[] };

const isDesktopViewport = () => typeof window !== "undefined" && window.innerWidth >= 1440;

export function Navigation({ menuItems }: DashboardNavigationProps) {
  const { isMobileNavOpen, setIsMobileNavOpen } = useMobileNavigation();

  const { permissions } = usePermissions({
    required: [PERMISSIONS.ENV_MANAGE],
  });
  const { hasAccess: canAccessLearningPathAdmin } = usePermissions({
    required: [
      PERMISSIONS.LEARNING_PATH_CREATE,
      PERMISSIONS.LEARNING_PATH_UPDATE,
      PERMISSIONS.LEARNING_PATH_UPDATE_OWN,
      PERMISSIONS.LEARNING_PATH_COURSE_UPDATE,
      PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN,
      PERMISSIONS.LEARNING_PATH_DELETE,
      PERMISSIONS.LEARNING_PATH_ENROLLMENT,
      PERMISSIONS.LEARNING_PATH_EXPORT,
    ],
  });
  const { hasAccess: canReadLearningPaths } = usePermissions({
    required: [PERMISSIONS.LEARNING_PATH_READ, PERMISSIONS.MANAGED_GROUP_RESULTS_READ],
  });

  const { t } = useTranslation();
  const { pathname } = useLocation();
  // Read the viewport on the first render so the desktop sidebar is never briefly inert.
  const [is2xlBreakpoint, setIs2xlBreakpoint] = useState(isDesktopViewport);
  const { data: isStripeConfigured } = useStripeConfigured();
  const { data: phishingConfiguration, isError: isPhishingConfigurationError } =
    usePhishingConfiguration(matchesRequirement(permissions, routeAccessConfig.phishing));
  const { data: competenciesConfiguration, isError: isCompetenciesConfigurationError } =
    useCompetenciesConfiguration(matchesRequirement(permissions, routeAccessConfig.competencies));

  const { data: globalSettings } = useGlobalSettings();

  const language = useLanguageStore((state) => state.language);

  const { data: user } = useCurrentUser();

  const hasConfigurationIssues = useHasConfigurationIssues();

  const { isSidebarCollapsed, toggleSidebarCollapsed } = useNavigationStore();

  const asideRef = useRef<HTMLElement>(null);
  const wasMobileNavOpen = useRef(isMobileNavOpen);

  useEffect(() => {
    const wasOpen = wasMobileNavOpen.current;

    wasMobileNavOpen.current = isMobileNavOpen;

    // Resizing to desktop closes the menu and hides the toggle; the nav stays usable there.
    if (!wasOpen || isMobileNavOpen || isDesktopViewport()) return;

    // Only reclaim focus lost with the closing menu, not focus another surface (e.g. helpdesk) took.
    const focused = document.activeElement;

    if (focused === document.body || asideRef.current?.contains(focused)) {
      document.querySelector<HTMLButtonElement>("[data-mobile-menu-toggle]")?.focus();
    }
  }, [isMobileNavOpen]);

  useEffect(() => {
    // Links outside the menu, such as the phone tab bar, navigate without closing it.
    setIsMobileNavOpen(false);
  }, [pathname, setIsMobileNavOpen]);

  useEffect(() => {
    if (!isMobileNavOpen) return;

    // The open drawer covers the page and the tab bar; keep them out of the Tab order.
    const coveredElements = Array.from(
      document.querySelectorAll<HTMLElement>("main, [data-mobile-tab-bar]"),
    );

    coveredElements.forEach((element) => element.setAttribute("inert", ""));

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMobileNavOpen(false);
    };

    document.addEventListener("keydown", closeOnEscape);

    return () => {
      coveredElements.forEach((element) => element.removeAttribute("inert"));
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isMobileNavOpen, setIsMobileNavOpen]);

  const isLearningPathsEnabled = globalSettings?.learningPathsEnabled !== false;

  const { data: studentLearningPaths } = useLearningPaths(
    { page: 1, perPage: 1, language },
    {
      enabled:
        isLearningPathsEnabled && canReadLearningPaths && !canAccessLearningPathAdmin && !!user?.id,
    },
  );

  const shouldShowLearningPaths =
    canAccessLearningPathAdmin || Boolean(studentLearningPaths?.pagination.totalItems);

  useEffect(() => {
    const updateBreakpoint = () => setIs2xlBreakpoint(isDesktopViewport());
    updateBreakpoint();
    window.addEventListener("resize", updateBreakpoint);
    return () => {
      window.removeEventListener("resize", updateBreakpoint);
    };
  }, []);

  if (!menuItems) {
    menuItems = mapNavigationItems(
      getNavigationConfig(
        t,
        globalSettings?.QAEnabled,
        globalSettings?.newsEnabled,
        globalSettings?.articlesEnabled,
        isStripeConfigured?.enabled,
        isLearningPathsEnabled,
        shouldShowLearningPaths,
        phishingConfiguration?.enabled === true && !isPhishingConfigurationError,
        user?.roleSlugs ?? [],
        competenciesConfiguration?.enabled === true && !isCompetenciesConfigurationError,
        areLeaderboardsEnabled(globalSettings),
        globalSettings?.gamificationEnabled === true,
        globalSettings?.forumEnabled === true,
      ),
    );
  }

  if (shouldHideTopbarAndSidebar(pathname)) return null;

  // Below 2xl a closed drawer is only moved off screen, so keep it out of focus and AT.
  const isNavHidden = !isMobileNavOpen && !is2xlBreakpoint;
  const showNavigationLabels = !isSidebarCollapsed || !is2xlBreakpoint;
  const shouldShowTooltips = isSidebarCollapsed && is2xlBreakpoint;

  return (
    <TooltipProvider>
      {/* Below 2xl the menu is a drawer over the page; the scrim closes it. */}
      {isMobileNavOpen && !is2xlBreakpoint && (
        <div
          aria-hidden="true"
          onClick={() => setIsMobileNavOpen(false)}
          className="fixed inset-0 z-50 bg-[color-mix(in_srgb,var(--mds-color-text)_40%,transparent)]"
        />
      )}
      <aside
        ref={asideRef}
        // React 18 renders unknown attributes from strings. React 19 takes a boolean; switch to true on upgrade.
        inert={isNavHidden ? "" : undefined}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-80 max-w-[86vw] flex-col gap-y-mds-16 overflow-hidden bg-mds-bg-surface px-mds-12 py-mds-16 shadow-mds-beautiful",
          "transition-transform duration-mds-element ease-mds-brand motion-reduce:transition-none",
          isMobileNavOpen ? "translate-x-0" : "-translate-x-full",
          "2xl:sticky 2xl:top-0 2xl:z-auto 2xl:h-full 2xl:max-w-none 2xl:translate-x-0 2xl:border-r 2xl:border-mds-border 2xl:shadow-none 2xl:transition-[width,padding] 3xl:static",
          isSidebarCollapsed ? "2xl:w-mds-80 2xl:px-mds-8" : "2xl:w-64 2xl:px-mds-12",
        )}
      >
        <NavigationHeader
          is2xlBreakpoint={is2xlBreakpoint}
          isSidebarCollapsed={isSidebarCollapsed && is2xlBreakpoint}
          onClose={() => setIsMobileNavOpen(false)}
        />

        <nav className="scrollbar-hide flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain 2xl:justify-between 2xl:overflow-hidden">
          <div className="scrollbar-hide flex shrink-0 flex-col gap-y-mds-4 2xl:min-h-0 2xl:flex-1 2xl:shrink 2xl:overflow-y-auto 2xl:overscroll-contain">
            {menuItems
              .filter(
                ({ restrictedAccessRequirement, restrictedManagingTenantAdmin }) =>
                  matchesRequirement(permissions, restrictedAccessRequirement) &&
                  (!restrictedManagingTenantAdmin ||
                    (user?.isManagingTenantAdmin && !user?.isSupportMode)),
              )
              .map((group) => (
                <NavigationMenu
                  key={group.title}
                  menuItems={group.items as unknown as LeafMenuItem[]}
                  permissions={permissions}
                  setIsMobileNavOpen={setIsMobileNavOpen}
                  isExpandable={group.isExpandable}
                  expandableLabel={group.title}
                  expandableIcon={group.icon}
                  testId={group.testId}
                  showNavigationLabels={showNavigationLabels}
                  shouldShowTooltips={shouldShowTooltips}
                  isSidebarCollapsed={isSidebarCollapsed}
                />
              ))}
          </div>

          <div className="mt-mds-12 shrink-0 2xl:mt-0">
            <NavigationFooter
              setIsMobileNavOpen={setIsMobileNavOpen}
              hasConfigurationIssues={hasConfigurationIssues}
              showNavigationLabels={showNavigationLabels}
            />
          </div>
        </nav>

        {is2xlBreakpoint && (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-expanded={!isSidebarCollapsed}
            // Expanded, the visible text names the button; collapsed, only the icon is shown.
            aria-label={
              isSidebarCollapsed ? t("navigationSideBar.ariaLabels.expandSidebar") : undefined
            }
            className={cn(
              navigationItemClassName({ isCompact: isSidebarCollapsed }),
              "shrink-0 font-normal",
              { "pr-mds-12": !isSidebarCollapsed },
            )}
          >
            <Icon
              name="PanelLeftClose"
              aria-hidden="true"
              className={cn(navigationItemIconClassName(), { "-scale-x-100": isSidebarCollapsed })}
            />
            {!isSidebarCollapsed && <span>{t("navigationSideBar.collapseMenu")}</span>}
          </button>
        )}
      </aside>
    </TooltipProvider>
  );
}
