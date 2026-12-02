import { useMutation } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { sessionKey } from "~/api/queries/liveCreators/keys";
import { queryClient } from "~/api/queryClient";

import type { LiveCreatorDomain } from "~/modules/LiveCreators/liveCreator.types";
export function usePreviewLiveCreator(domain: LiveCreatorDomain, id: string) {
  return useMutation({
    mutationFn: async (
      input: Parameters<typeof ApiClient.api.liveCreatorsControllerPreviewCreatorChanges>[2],
    ) => {
      const response = (
        await ApiClient.api.liveCreatorsControllerPreviewCreatorChanges(domain, id, input)
      ).data.data;
      return { ...response, impact: { ...response.impact } };
    },
    onError: () => queryClient.invalidateQueries({ queryKey: sessionKey(domain, id), exact: true }),
  });
}
