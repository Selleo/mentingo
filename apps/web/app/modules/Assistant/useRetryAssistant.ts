import { useCallback } from "react";

import { useAssistantAvailability } from "~/api/queries/assistant/useAssistantAvailability";
import { queryClient } from "~/api/queryClient";

/** Reloads everything that failed on the Assistant, so one button recovers the whole page. */
export function useRetryAssistant() {
  const { refetch: refetchAvailability } = useAssistantAvailability();

  return useCallback(() => {
    void refetchAvailability();
    void queryClient.refetchQueries({
      queryKey: ["assistant"],
      type: "active",
      predicate: (query) => query.state.status === "error",
    });
  }, [refetchAvailability]);
}
