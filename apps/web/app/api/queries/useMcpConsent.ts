import { requireDefined } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "../api-client";

export function useMcpConsent(consent: string | null) {
  return useQuery({
    queryKey: ["mcpConsent", consent],
    queryFn: async () => {
      const response = await ApiClient.api.mcpConsentControllerGetConsent(
        requireDefined(consent, "MCP consent query requires a consent id"),
      );
      return response.data.data;
    },
    enabled: Boolean(consent),
    retry: false,
    staleTime: 0,
  });
}
