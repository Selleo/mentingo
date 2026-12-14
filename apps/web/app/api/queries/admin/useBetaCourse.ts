import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";

import { ApiClient } from "../../api-client";

import type { GetBetaCourseByIdResponse } from "../../generated-api";
import type { SupportedLanguages } from "@repo/shared";

export const COURSE_QUERY_KEY = ["beta-course", "admin"];

/** With a version ID, reads that published version of the course instead of the editable one. */
export const courseQueryOptions = (
  id: string,
  language?: SupportedLanguages,
  courseVersionId?: string,
) =>
  queryOptions({
    queryKey: [COURSE_QUERY_KEY, { id, language, ...(courseVersionId ? { courseVersionId } : {}) }],
    queryFn: async () => {
      const response = await ApiClient.api.courseControllerGetBetaCourseById({
        id,
        language,
        ...(courseVersionId ? { courseVersionId } : {}),
      });
      return response.data;
    },
    select: (data: GetBetaCourseByIdResponse) => data.data,
  });

export function useBetaCourseById(
  id: string,
  language: SupportedLanguages,
  courseVersionId?: string,
) {
  return useQuery(courseQueryOptions(id, language, courseVersionId));
}

export function useBetaCourseByIdSuspense(id: string, language: SupportedLanguages) {
  return useSuspenseQuery(courseQueryOptions(id, language));
}
