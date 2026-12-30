import { AUTOMATION_STATUSES } from "@repo/shared";

import { useDisableAutomation } from "~/api/mutations/automations/useDisableAutomation";
import { useEnableAutomation } from "~/api/mutations/automations/useEnableAutomation";

import type { AutomationDto } from "@repo/shared";

/** Turns an automation on or off. Only an applied, unarchived automation can be turned on. */
export function useAutomationStatusToggle(automation: AutomationDto) {
  const { mutateAsync: enableAutomation, isPending: isEnabling } = useEnableAutomation();
  const { mutateAsync: disableAutomation, isPending: isDisabling } = useDisableAutomation();

  const isEnabled = automation.status === AUTOMATION_STATUSES.ENABLED;
  const isArchived = automation.status === AUTOMATION_STATUSES.ARCHIVED;
  const canEnable =
    !isArchived && !automation.hasUnappliedChanges && Boolean(automation.appliedDefinition);

  return {
    isEnabled,
    isPending: isEnabling || isDisabling,
    canToggle: isEnabled || canEnable,
    toggle: () => {
      const changeStatus = isEnabled ? disableAutomation : enableAutomation;

      void changeStatus(automation.id).catch(() => undefined);
    },
  };
}
