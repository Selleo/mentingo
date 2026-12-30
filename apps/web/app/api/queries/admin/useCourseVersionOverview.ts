import { queryOptions, useQuery } from "@tanstack/react-query";

import { ApiClient } from "../../api-client";
import { queryClient } from "../../queryClient";

import type { GetCourseVersionOverviewResponse } from "../../generated-api";

export const COURSE_VERSIONS_QUERY_KEY = ["courseVersions"];

export const courseVersionOverviewQueryOptions = (courseId: string, enabled = true) =>
  queryOptions({
    queryKey: [...COURSE_VERSIONS_QUERY_KEY, "overview", { courseId }],
    enabled,
    staleTime: 0,
    queryFn: async () => {
      const response =
        await ApiClient.api.courseVersionControllerGetCourseVersionOverview(courseId);
      return response.data;
    },
    select: (data: GetCourseVersionOverviewResponse) => data.data,
  });

/** Call it when a draft starts, is published or is discarded outside the version bar. */
export const refreshCourseVersionOverview = (courseId: string) =>
  queryClient.invalidateQueries({ queryKey: courseVersionOverviewQueryOptions(courseId).queryKey });

export function useCourseVersionOverview(courseId: string, enabled = true) {
  return useQuery(courseVersionOverviewQueryOptions(courseId, enabled));
}
