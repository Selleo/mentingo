import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { queryClient } from "~/api/queryClient";
import { appendTurnEvents } from "~/modules/LiveCreators/creatorTurnChanges";
import { replayCreatorEvents } from "~/modules/LiveCreators/liveCreatorDraft";

import { sessionKey, turnChangesKey } from "./keys";
import { creatorItem, creatorSnapshot } from "./response";

import type { CreatorTurnChanges } from "~/modules/LiveCreators/creatorTurnChanges";
import type {
  LiveCreatorDomain,
  LiveCreatorSnapshot,
} from "~/modules/LiveCreators/liveCreator.types";

export function useCreatorSession(domain: LiveCreatorDomain, id: string) {
  const key = sessionKey(domain, id);
  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const before = queryClient.getQueryData<LiveCreatorSnapshot>(key);
      let next: LiveCreatorSnapshot | undefined;
      if (before?.status === "generating") {
        const page = (
          await ApiClient.api.liveCreatorsControllerGetCreatorEvents(domain, id, {
            afterSequence: before.sequence,
          })
        ).data.data;
        const events = page.events.map((event) => ({
          ...event,
          item: event.item ? creatorItem(event.item) : undefined,
        }));
        queryClient.setQueryData<CreatorTurnChanges>(
          turnChangesKey(domain, id),
          (log) => log && appendTurnEvents(log, events),
        );
        next = replayCreatorEvents(before, events);
      }
      next ??= creatorSnapshot(
        (await ApiClient.api.liveCreatorsControllerGetCreatorSession(domain, id)).data.data,
      );
      const current = queryClient.getQueryData<LiveCreatorSnapshot>(key);
      return current && current.sequence > next.sequence ? current : next;
    },
    refetchInterval: (state) => (state.state.data?.status === "generating" ? 400 : 4000),
  });
}
