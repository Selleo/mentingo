import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { ApiClient } from "~/api/api-client";
import { queryClient } from "~/api/queryClient";
import { appendTurnEvents, EMPTY_TURN_CHANGES } from "~/modules/LiveCreators/creatorTurnChanges";

import { turnChangesKey } from "./keys";
import { creatorItem } from "./response";

import type { CreatorTurnChanges } from "~/modules/LiveCreators/creatorTurnChanges";
import type { LiveCreatorSnapshot } from "~/modules/LiveCreators/liveCreator.types";

/** Follows the session's events. While AI works, `useCreatorSession` adds the ones it already read. */
export function useCreatorTurnChanges({ domain, sessionId, sequence }: LiveCreatorSnapshot) {
  const key = turnChangesKey(domain, sessionId);
  const query = useQuery({
    queryKey: key,
    staleTime: Infinity,
    queryFn: async () => {
      let log = queryClient.getQueryData<CreatorTurnChanges>(key) ?? EMPTY_TURN_CHANGES;
      for (;;) {
        const { events } = (
          await ApiClient.api.liveCreatorsControllerGetCreatorEvents(domain, sessionId, {
            afterSequence: log.sequence,
          })
        ).data.data;
        const next = appendTurnEvents(
          log,
          events.map((event) => ({
            ...event,
            item: event.item ? creatorItem(event.item) : undefined,
          })),
        );
        if (next.sequence === log.sequence) break;
        log = next;
      }
      const current = queryClient.getQueryData<CreatorTurnChanges>(key);
      return current && current.sequence > log.sequence ? current : log;
    },
  });
  const { refetch } = query;
  const known = query.data?.sequence;
  useEffect(() => {
    if (known !== undefined && known < sequence) void refetch({ cancelRefetch: false });
  }, [known, sequence, refetch]);
  return query;
}
