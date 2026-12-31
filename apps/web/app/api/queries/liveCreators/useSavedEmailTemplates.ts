import { PERMISSIONS } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { EMAIL_TEMPLATES_QUERY_KEY } from "~/api/queries/useEmailTemplates";
import { hasPermission } from "~/common/permissions/permission.utils";

/** Saved emails behind a draft. Empty when the author may not read email templates. */
export function useSavedEmailTemplates(ids: string[]) {
  const { data: user } = useCurrentUser();
  const allowed = hasPermission(user?.permissions, PERMISSIONS.EMAIL_TEMPLATE_MANAGE);
  return useQuery({
    queryKey: [...EMAIL_TEMPLATES_QUERY_KEY, "creator-originals", ids],
    enabled: allowed && ids.length > 0,
    queryFn: () =>
      Promise.all(
        ids.map(
          async (id) =>
            (await ApiClient.api.emailTemplateManagementControllerGetEmailTemplate(id)).data.data,
        ),
      ),
  });
}
