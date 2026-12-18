import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

export const VOICE_USAGE_QUERY_KEY = ["settings", "voiceUsage"] as const;

export function useVoiceUsage() {
  return useQuery({
    queryKey: VOICE_USAGE_QUERY_KEY,
    queryFn: async () => (await ApiClient.api.settingsControllerGetVoiceUsage()).data.data,
    staleTime: 60000,
    refetchInterval: 60000,
    retry: false,
  });
}
