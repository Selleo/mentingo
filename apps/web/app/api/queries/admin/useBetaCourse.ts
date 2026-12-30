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

const isQueryOfCourse = (queryKey: readonly unknown[] | undefined, id: string) => {
  const params = queryKey?.[1];

  return Boolean(params && typeof params === "object" && "id" in params && params.id === id);
};

/**
 * Keeps showing the course while another of its languages or versions loads, so the editor does
 * not fall back to its loading state.
 */
export function useBetaCourseById(
  id: string,
  language: SupportedLanguages,
  courseVersionId?: string,
) {
  return useQuery({
    ...courseQueryOptions(id, language, courseVersionId),
    placeholderData: (previousData, previousQuery) =>
      isQueryOfCourse(previousQuery?.queryKey, id) ? previousData : undefined,
  });
}

export function useBetaCourseByIdSuspense(id: string, language: SupportedLanguages) {
  return useSuspenseQuery(courseQueryOptions(id, language));
}
