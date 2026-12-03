import { useMutation } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { sessionKey } from "~/api/queries/liveCreators/keys";
import { creatorSnapshot } from "~/api/queries/liveCreators/response";
import { queryClient } from "~/api/queryClient";

import type { LiveCreatorDomain } from "~/modules/LiveCreators/liveCreator.types";

export function useOpenLiveCreator() {
  return useMutation({
    mutationFn: async ({
      domain,
      input,
    }: {
      domain: LiveCreatorDomain;
      input: Parameters<typeof ApiClient.api.liveCreatorsControllerOpenCreatorSession>[1];
    }) =>
      creatorSnapshot(
        (await ApiClient.api.liveCreatorsControllerOpenCreatorSession(domain, input)).data.data,
      ),
    onSuccess: (snapshot) =>
      queryClient.setQueryData(sessionKey(snapshot.domain, snapshot.sessionId), snapshot),
  });
}
