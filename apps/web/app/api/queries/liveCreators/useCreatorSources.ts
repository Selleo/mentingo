import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

import { sourcesKey } from "./keys";

import type { LiveCreatorSnapshot } from "~/modules/LiveCreators/liveCreator.types";

export function useCreatorSources({ domain, sessionId }: LiveCreatorSnapshot) {
  return useQuery({
    queryKey: sourcesKey(domain, sessionId),
    queryFn: async () =>
      (await ApiClient.api.liveCreatorsControllerListCreatorSources(domain, sessionId)).data.data
        .sources,
  });
}
