import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ApiClient } from "~/api/api-client";
import { sessionKey } from "~/api/queries/liveCreators/keys";
import { queryClient } from "~/api/queryClient";
import { useToast } from "~/components/ui/use-toast";

import type { LiveCreatorDomain } from "~/modules/LiveCreators/liveCreator.types";
export function useApplyLiveCreator(domain: LiveCreatorDomain, id: string) {
  const { t } = useTranslation();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (
      input: Parameters<typeof ApiClient.api.liveCreatorsControllerApplyCreatorChanges>[2],
    ) =>
      (await ApiClient.api.liveCreatorsControllerApplyCreatorChanges(domain, id, input)).data.data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [domain] });
      if (domain === "automations")
        await queryClient.invalidateQueries({ queryKey: ["email-templates"] });
      toast({ description: t("liveCreator.changesSaved") });
    },
    onError: () => queryClient.invalidateQueries({ queryKey: sessionKey(domain, id), exact: true }),
  });
}
