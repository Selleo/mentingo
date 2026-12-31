import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

export const TENANT_SUBSCRIPTION_QUERY_KEY = "tenantSubscription";
export const TENANT_SUBSCRIPTION_OVERVIEW_QUERY_KEY = [TENANT_SUBSCRIPTION_QUERY_KEY, "overview"];

const ACTIVATION_POLL_INTERVAL_MILLISECONDS = 3000;
const SUBSCRIPTION_STALE_TIME_MILLISECONDS = 30_000;

/** Resolves to null when the organization's subscription is not managed here. */
export function useTenantSubscription({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: TENANT_SUBSCRIPTION_OVERVIEW_QUERY_KEY,
    queryFn: async () => {
      const response = await ApiClient.api.tenantSubscriptionControllerGetTenantSubscription();

      return response.data.data;
    },
    enabled,
    staleTime: SUBSCRIPTION_STALE_TIME_MILLISECONDS,
    refetchInterval: ({ state: { data } }) =>
      data?.isActivating ? ACTIVATION_POLL_INTERVAL_MILLISECONDS : false,
  });
}
