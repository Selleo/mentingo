import { COURSES_TABLE_PERMISSIONS } from "~/config/routeAccessConfig";
import { usePermissions } from "~/hooks/usePermissions";
import { useLearningPathsAvailability } from "~/modules/LearningPaths/hooks/useLearningPathsAvailability";

import { COURSES_VIEWS, type CoursesView } from "../utils/coursesView";

/** Views of the courses area the current person can open, in the order the switch shows them. */
export function useCoursesViews(): CoursesView[] {
  const { hasAccess: canOpenCoursesTable } = usePermissions({
    required: COURSES_TABLE_PERMISSIONS,
  });
  const areLearningPathsAvailable = useLearningPathsAvailability();

  return [
    COURSES_VIEWS.CATALOGUE,
    ...(canOpenCoursesTable ? [COURSES_VIEWS.TABLE] : []),
    ...(areLearningPathsAvailable ? [COURSES_VIEWS.PATHS] : []),
  ];
}
