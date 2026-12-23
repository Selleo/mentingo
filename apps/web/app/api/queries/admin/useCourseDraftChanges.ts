import { queryOptions, useQuery } from "@tanstack/react-query";

import { ApiClient } from "../../api-client";

import { COURSE_VERSIONS_QUERY_KEY } from "./useCourseVersionOverview";

import type { GetCourseDraftChangesResponse } from "../../generated-api";

export const courseDraftChangesQueryOptions = (courseId: string, enabled = true) =>
  queryOptions({
    queryKey: [...COURSE_VERSIONS_QUERY_KEY, "draftChanges", { courseId }],
    enabled,
    // Every edit of the draft changes this; publishing must always compare the draft as it is now.
    staleTime: 0,
    queryFn: async () => {
      const response = await ApiClient.api.courseVersionControllerGetCourseDraftChanges(courseId);
      return response.data;
    },
    select: (data: GetCourseDraftChangesResponse) => data.data,
  });

export function useCourseDraftChanges(courseId: string, enabled = true) {
  return useQuery(courseDraftChangesQueryOptions(courseId, enabled));
}
