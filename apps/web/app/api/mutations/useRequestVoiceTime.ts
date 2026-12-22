import { useMutation } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { VOICE_USAGE_QUERY_KEY } from "~/api/queries/useVoiceUsage";
import { queryClient } from "~/api/queryClient";

import type { RequestVoiceTimeBody } from "~/api/generated-api";

export function useRequestVoiceTime() {
  return useMutation({
    mutationFn: async (body: RequestVoiceTimeBody) =>
      (await ApiClient.api.settingsControllerRequestVoiceTime(body)).data.data,
    retry: false,
    onSettled: () => queryClient.invalidateQueries({ queryKey: VOICE_USAGE_QUERY_KEY }),
  });
}
