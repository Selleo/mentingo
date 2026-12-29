import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

import { TENANT_SUBSCRIPTION_QUERY_KEY } from "./useTenantSubscription";

import type { GetSubscriptionChangeQuoteBody } from "~/api/generated-api";

/** What a change costs now and from the next renewal, never cached because the customer confirms these amounts. */
export function useSubscriptionChangeQuote(selection: GetSubscriptionChangeQuoteBody) {
  return useQuery({
    queryKey: [TENANT_SUBSCRIPTION_QUERY_KEY, "changeQuote", selection],
    queryFn: async () => {
      const response =
        await ApiClient.api.tenantSubscriptionControllerGetSubscriptionChangeQuote(selection);

      return response.data.data;
    },
    staleTime: 0,
    gcTime: 0,
  });
}
