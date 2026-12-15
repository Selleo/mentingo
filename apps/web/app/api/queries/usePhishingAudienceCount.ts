import { requireDefined } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "../api-client";

type Audience = Parameters<typeof ApiClient.api.phishingControllerCountPhishingAudience>[0];

export function usePhishingAudienceCount(audience: Audience | null) {
  return useQuery({
    queryKey: ["phishing", "audience", audience],
    queryFn: async () => {
      const { userIds, groupIds } = requireDefined(
        audience,
        "Phishing audience count requires an audience",
      );
      const response = await ApiClient.api.phishingControllerCountPhishingAudience({
        userIds,
        groupIds,
      });

      return response.data.data.count;
    },
    enabled: !!audience,
  });
}
