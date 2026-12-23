import { queryOptions, useQuery } from "@tanstack/react-query";

import { ApiClient } from "../../api-client";

import { COURSE_VERSIONS_QUERY_KEY } from "./useCourseVersionOverview";

import type { GetCourseVersionHistoryResponse } from "../../generated-api";

export const courseVersionHistoryQueryOptions = (courseId: string, enabled = true) =>
  queryOptions({
    queryKey: [...COURSE_VERSIONS_QUERY_KEY, "history", { courseId }],
    enabled,
    queryFn: async () => {
      const response = await ApiClient.api.courseVersionControllerGetCourseVersionHistory(courseId);
      return response.data;
    },
    select: (data: GetCourseVersionHistoryResponse) => data.data,
  });

export function useCourseVersionHistory(courseId: string, enabled = true) {
  return useQuery(courseVersionHistoryQueryOptions(courseId, enabled));
}
