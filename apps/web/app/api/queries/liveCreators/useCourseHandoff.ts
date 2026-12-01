import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { useAssistantScope, inAssistantSession } from "~/api/assistantIdentity";

export function useCourseHandoff(threadId?: string, messageId?: string) {
  const scope = useAssistantScope();
  return useQuery({
    queryKey: [...(scope ?? ["assistant", "anonymous"]), "course-handoff", threadId, messageId],
    enabled: !!scope && !!threadId && !!messageId,
    queryFn: () =>
      inAssistantSession(scope, async () => {
        if (!threadId || !messageId) throw Error("missing handoff");
        return (await ApiClient.api.assistantControllerGetCourseHandoff(threadId, messageId)).data
          .data.history;
      }),
    retry: false,
  });
}
