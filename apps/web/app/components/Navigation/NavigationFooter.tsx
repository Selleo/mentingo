import { PERMISSIONS } from "@repo/shared";
import { type Dispatch, type SetStateAction, useRef, useState } from "react";

import { useCurrentUser } from "~/api/queries";
import { Separator } from "~/components/ui/separator";
import { usePermissions } from "~/hooks/usePermissions";
import { NotificationsNavigationItem } from "~/modules/Notifications/components";
import { HelpdeskLauncher } from "~/modules/SelfOnboarding/SelfOnboardingLauncher";

import { MobileNavigationFooterItems } from "./MobileNavigationFooterItems";

type NavigationFooterProps = {
  setIsMobileNavOpen: Dispatch<SetStateAction<boolean>>;
  hasConfigurationIssues?: boolean;
  showNavigationLabels: boolean;
};

/**
 * Account and help items of the mobile menu. At 2xl notifications, help and the account menu
 * live in the top bar (TopBar), so nothing here is shown on desktop.
 */
export function NavigationFooter({
  setIsMobileNavOpen,
  hasConfigurationIssues,
  showNavigationLabels,
}: NavigationFooterProps) {
  const [isHelpdeskOpen, setIsHelpdeskOpen] = useState(false);
  const helpdeskReturnFocusRef = useRef<HTMLButtonElement | null>(null);

  const { data: user } = useCurrentUser();
  const { hasAccess: canViewAnnouncements } = usePermissions({
    required: [PERMISSIONS.ANNOUNCEMENT_READ],
  });
  const { hasAccess: canViewActivityLogs } = usePermissions({
    required: [PERMISSIONS.ACTIVITY_LOG_READ],
  });

  return (
    <>
      <menu className="grid w-full grid-cols-4 gap-x-mds-8 gap-y-mds-4 md:grid-cols-8 2xl:hidden">
        {canViewAnnouncements && (
          <NotificationsNavigationItem
            // Phones reach notifications from the bottom tab bar (Alerts).
            className="col-span-4 max-md:hidden md:col-span-8"
            showLabel={showNavigationLabels}
            onMobileNavigate={() => setIsMobileNavOpen(false)}
          />
        )}

        <li className="col-span-4 md:col-span-8">
          <Separator className="bg-primary-200" />
        </li>

        <MobileNavigationFooterItems
          setIsMobileNavOpen={setIsMobileNavOpen}
          userId={user?.id}
          isSupportMode={Boolean(user?.isSupportMode)}
          hasConfigurationIssues={hasConfigurationIssues}
          canViewActivityLogs={canViewActivityLogs}
          onOpenHelp={(trigger) => {
            helpdeskReturnFocusRef.current = trigger;
            setIsHelpdeskOpen(true);
          }}
        />
      </menu>
      <HelpdeskLauncher
        open={isHelpdeskOpen}
        onOpenChange={setIsHelpdeskOpen}
        onRestoreFocus={() => helpdeskReturnFocusRef.current?.focus()}
        onAskAssistant={() => setIsMobileNavOpen(false)}
      />
    </>
  );
}
