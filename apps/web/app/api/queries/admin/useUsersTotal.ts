import { useQuery } from "@tanstack/react-query";

import { usersQueryOptions } from "../useUsers";

/** How many active users there are, the same people the users table lists by default. */
export function useUsersTotal({ enabled }: { enabled: boolean }) {
  return useQuery({
    ...usersQueryOptions({ page: 1, perPage: 1, archived: false }, { enabled }),
    select: (response) => response.pagination.totalItems,
  });
}
