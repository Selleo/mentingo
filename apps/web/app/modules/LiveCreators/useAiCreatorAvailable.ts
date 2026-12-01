import { PERMISSIONS, type AssistantCreatorDomain } from "@repo/shared";

import { useLumaConfigured } from "~/api/queries/useLumaConfigured";
import { usePermissions } from "~/hooks/usePermissions";

const requiredPermissions = {
  courses: [PERMISSIONS.COURSE_CREATE, PERMISSIONS.COURSE_AI_GENERATION],
  automations: [PERMISSIONS.AUTOMATION_MANAGE],
  competencies: [PERMISSIONS.COMPETENCIES_USE, PERMISSIONS.COMPETENCIES_MANAGE],
};

export function useAiCreatorAvailable(domain: AssistantCreatorDomain) {
  const { hasAccess } = usePermissions({ all: requiredPermissions[domain] });
  const { data: luma } = useLumaConfigured();
  return hasAccess && luma?.courseGenerationEnabled === true;
}
