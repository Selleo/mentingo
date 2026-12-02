import { queryOptions, useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

export const tenantAccessEndedPageQueryOptions = queryOptions({
  queryKey: ["tenant-access-ended-page"],
  queryFn: async () => {
    const response = await ApiClient.api.tenantAccessControllerGetEndedPage();
    return response.data.data;
  },
  retry: false,
});

export function useTenantAccessEndedPage() {
  return useQuery(tenantAccessEndedPageQueryOptions);
}
