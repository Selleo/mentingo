import { queryOptions, useQuery } from "@tanstack/react-query";

import { ApiClient } from "../../api-client";

import { COURSE_VERSIONS_QUERY_KEY } from "./useCourseVersionOverview";

import type { GetCourseStatisticsVersionsResponse } from "../../generated-api";

export const courseStatisticsVersionsQueryOptions = (courseId: string, enabled = true) =>
  queryOptions({
    queryKey: [...COURSE_VERSIONS_QUERY_KEY, "statistics", { courseId }],
    enabled,
    queryFn: async () => {
      const response =
        await ApiClient.api.courseStatisticsControllerGetCourseStatisticsVersions(courseId);
      return response.data;
    },
    select: (data: GetCourseStatisticsVersionsResponse) => data.data,
  });

export function useCourseStatisticsVersions(courseId: string, enabled = true) {
  return useQuery(courseStatisticsVersionsQueryOptions(courseId, enabled));
}
