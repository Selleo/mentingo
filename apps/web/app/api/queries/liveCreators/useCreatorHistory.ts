import { useInfiniteQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

import type { LiveCreatorDomain } from "~/modules/LiveCreators/liveCreator.types";

export function useCreatorHistory(domain: LiveCreatorDomain, search: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["creator-history", domain, search],
    enabled,
    staleTime: 0,
    refetchOnMount: "always",
    initialPageParam: 0,
    queryFn: async ({ pageParam }) =>
      (
        await ApiClient.api.liveCreatorsControllerListCreatorSessions(domain, {
          search,
          offset: pageParam,
        })
      ).data.data,
    getNextPageParam: (lastPage, _pages, offset) =>
      lastPage.hasMore ? offset + lastPage.sessions.length : undefined,
  });
}
