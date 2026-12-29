import { useQuery } from "@tanstack/react-query";

import { groupsTableQueryOptions } from "./useGroupsTable";

export function useGroupsTotal({ enabled }: { enabled: boolean }) {
  return useQuery({
    ...groupsTableQueryOptions({ page: 1, perPage: 1 }),
    select: (response) => response.pagination.totalItems,
    enabled,
  });
}
