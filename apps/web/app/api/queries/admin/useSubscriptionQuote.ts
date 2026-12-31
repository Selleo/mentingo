import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

import { TENANT_SUBSCRIPTION_QUERY_KEY } from "./useTenantSubscription";

import type { GetSubscriptionQuoteBody } from "~/api/generated-api";

/** The current price, never taken from the cache because the customer confirms exactly this amount. */
export function useSubscriptionQuote(selection: GetSubscriptionQuoteBody) {
  return useQuery({
    queryKey: [TENANT_SUBSCRIPTION_QUERY_KEY, "quote", selection],
    queryFn: async () => {
      const response =
        await ApiClient.api.tenantSubscriptionControllerGetSubscriptionQuote(selection);

      return response.data.data;
    },
    staleTime: 0,
    gcTime: 0,
  });
}
