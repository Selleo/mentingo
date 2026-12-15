import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

import type { RequestVoiceTimeBody } from "~/api/generated-api";

export function useRequestVoiceTime() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: RequestVoiceTimeBody) =>
      (await ApiClient.api.settingsControllerRequestVoiceTime(body)).data.data,
    retry: false,
    onSettled: () => client.invalidateQueries({ queryKey: ["settings", "voiceUsage"] }),
  });
}
