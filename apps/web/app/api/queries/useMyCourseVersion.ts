import { queryOptions, useQuery } from "@tanstack/react-query";

import { ApiClient } from "../api-client";

import { COURSE_VERSIONS_QUERY_KEY } from "./admin/useCourseVersionOverview";

import type { GetMyCourseVersionResponse } from "../generated-api";

export const myCourseVersionQueryOptions = (courseId: string, enabled = true) =>
  queryOptions({
    queryKey: [...COURSE_VERSIONS_QUERY_KEY, "mine", { courseId }],
    enabled,
    queryFn: async () => {
      const response = await ApiClient.api.courseVersionControllerGetMyCourseVersion(courseId);
      return response.data;
    },
    select: (data: GetMyCourseVersionResponse) => data.data,
  });

export function useMyCourseVersion(courseId: string, enabled = true) {
  return useQuery(myCourseVersionQueryOptions(courseId, enabled));
}
