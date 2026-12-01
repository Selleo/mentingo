import { PERMISSIONS } from "@repo/shared";

import { useConfigurationState } from "~/api/queries/admin/useConfigurationState";
import { usePermissions } from "~/hooks/usePermissions";

/** True when an environment manager has undismissed configuration issues to look at in Settings. */
export const useHasConfigurationIssues = () => {
  const { hasAccess: canManageEnvs } = usePermissions({ required: [PERMISSIONS.ENV_MANAGE] });

  const { data: configurationState } = useConfigurationState({ enabled: canManageEnvs });

  return Boolean(
    canManageEnvs && configurationState?.hasIssues && !configurationState?.isWarningDismissed,
  );
};
