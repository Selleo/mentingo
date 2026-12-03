import { useMutation } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { sourcesKey } from "~/api/queries/liveCreators/keys";
import { queryClient } from "~/api/queryClient";

import type { LiveCreatorSnapshot } from "~/modules/LiveCreators/liveCreator.types";

export function useChangeCreatorSource({ domain, sessionId }: LiveCreatorSnapshot) {
  return useMutation({
    mutationKey: sourcesKey(domain, sessionId),
    mutationFn: async (
      action:
        | { type: "upload"; file: File; sourceId: string }
        | { type: "remove"; id: string }
        | { type: "map"; id: string; mapping: string },
    ) => {
      if (action.type === "upload")
        await ApiClient.api.liveCreatorsControllerUploadCreatorSource(domain, sessionId, {
          sourceId: action.sourceId,
          file: action.file,
        });
      else if (action.type === "map")
        await ApiClient.api.liveCreatorsControllerMapCreatorSource(domain, sessionId, action.id, {
          mapping: action.mapping,
        });
      else
        await ApiClient.api.liveCreatorsControllerRemoveCreatorSource(domain, sessionId, action.id);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: sourcesKey(domain, sessionId) }),
  });
}
