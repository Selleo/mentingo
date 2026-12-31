import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { AUTOMATIONS_QUERY_KEY } from "~/api/queries/automations.keys";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import type { AutomationRecipientOptionType } from "@repo/shared";

export type RecipientReference = { type: AutomationRecipientOptionType; id: string };

/** Names of the people, groups and roles a draft refers to, by id. */
export function useAutomationRecipientNames(references: RecipientReference[]) {
  const language = useLanguageStore((state) => state.language);
  return useQuery({
    queryKey: [...AUTOMATIONS_QUERY_KEY, "recipient-names", references, language],
    enabled: references.length > 0,
    queryFn: async () => {
      const options = await Promise.all(
        references.map(
          async ({ type, id }) =>
            (
              await ApiClient.api.automationManagementControllerListAutomationRecipientOptions({
                type,
                id,
                language,
              })
            ).data.data,
        ),
      );
      return Object.fromEntries(options.flat().map(({ id, label }) => [id, label]));
    },
  });
}
