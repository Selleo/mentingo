import { type Dispatch, type SetStateAction, useRef, useState } from "react";

import { HelpdeskLauncher } from "~/modules/SelfOnboarding/SelfOnboardingLauncher";

import { MobileNavigationFooterItems } from "./MobileNavigationFooterItems";

type NavigationFooterProps = {
  setIsMobileNavOpen: Dispatch<SetStateAction<boolean>>;
  hasConfigurationIssues?: boolean;
};

/**
 * The drawer's Account section on phones. From md up help, notifications and the account menu
 * live in the top bar (TopBar), so nothing here is shown there.
 */
export function NavigationFooter({
  setIsMobileNavOpen,
  hasConfigurationIssues,
}: NavigationFooterProps) {
  const [isHelpdeskOpen, setIsHelpdeskOpen] = useState(false);
  const helpdeskReturnFocusRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <menu className="flex w-full flex-col gap-y-mds-4 md:hidden">
        <MobileNavigationFooterItems
          setIsMobileNavOpen={setIsMobileNavOpen}
          hasConfigurationIssues={hasConfigurationIssues}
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
