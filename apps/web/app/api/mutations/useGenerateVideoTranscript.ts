import { useMutation } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { transcriptQueryKey } from "~/api/queries/useTranscript";
import { queryClient } from "~/api/queryClient";

export function useGenerateVideoTranscript(videoId: string) {
  return useMutation({
    mutationFn: () => ApiClient.api.transcriptControllerGenerateVideoTranscript(videoId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: transcriptQueryKey(videoId) }),
  });
}
