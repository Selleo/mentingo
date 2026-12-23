import { useMutation } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { transcriptQueryKey } from "~/api/queries/useTranscript";
import { queryClient } from "~/api/queryClient";

import type { SaveVideoTranscriptBody } from "~/api/generated-api";

export function useSaveVideoTranscript(videoId: string) {
  return useMutation({
    mutationFn: (body: SaveVideoTranscriptBody) =>
      ApiClient.api.transcriptControllerSaveVideoTranscript(videoId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: transcriptQueryKey(videoId) }),
  });
}
