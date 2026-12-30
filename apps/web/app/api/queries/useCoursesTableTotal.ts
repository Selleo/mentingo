import { useQuery } from "@tanstack/react-query";

import { coursesTableQueryOptions, type CoursesTableParams } from "./useCoursesTable";

/**
 * How many courses a courses table query matches. Reads the same query the table runs, so it shares
 * its cache and prefetch instead of adding a request. Not suspense: callers show the count once loaded.
 */
export function useCoursesTableTotal(params: CoursesTableParams, { enabled = true } = {}) {
  return useQuery({
    ...coursesTableQueryOptions(params),
    select: (response) => response.pagination.totalItems,
    enabled,
  });
}
