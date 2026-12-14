import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

export function useVoiceUsage() {
  return useQuery({
    queryKey: ["settings", "voiceUsage"],
    queryFn: async () => (await ApiClient.api.settingsControllerGetVoiceUsage()).data.data,
    staleTime: 60000,
    refetchInterval: 60000,
    retry: false,
  });
}
