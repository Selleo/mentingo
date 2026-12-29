import { useCurrentUser } from "~/api/queries";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { useLearningPaths } from "~/api/queries/useLearningPaths";
import { matchesRequirement } from "~/common/permissions/permission.utils";
import { routeAccessConfig } from "~/config/routeAccessConfig";
import { usePermissions } from "~/hooks/usePermissions";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

/**
 * Whether development paths are worth linking to: always for people who manage them, and for
 * everyone else once at least one path is accessible to them.
 */
export function useLearningPathsAvailability() {
  const language = useLanguageStore((state) => state.language);
  const { data: user } = useCurrentUser();
  const { data: globalSettings } = useGlobalSettings();
  const { permissions } = usePermissions();
  const canManageLearningPaths = matchesRequirement(
    permissions,
    routeAccessConfig["admin/development-paths"],
  );
  const canReadLearningPaths = matchesRequirement(
    permissions,
    routeAccessConfig["development-paths"],
  );

  const isEnabled = globalSettings?.learningPathsEnabled !== false;

  const { data: accessibleLearningPaths } = useLearningPaths(
    { page: 1, perPage: 1, language },
    { enabled: isEnabled && canReadLearningPaths && !canManageLearningPaths && !!user?.id },
  );

  return (
    isEnabled && (canManageLearningPaths || Boolean(accessibleLearningPaths?.pagination.totalItems))
  );
}
