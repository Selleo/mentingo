import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { ApiClient } from "~/api/api-client";
import { invalidateGeneratedTranslationQueries } from "~/api/utils/invalidateGeneratedTranslationQueries";

import type { SupportedLanguages } from "@repo/shared";

export const courseTranslationJobKey = (courseId: string, language: SupportedLanguages) =>
  ["course-translation-job", courseId, language] as const;

export const isTranslationJobActive = (status: string | undefined) =>
  status === "queued" || status === "running";

export function useCourseTranslationJob(
  courseId: string,
  language: SupportedLanguages,
  enabled: boolean,
) {
  const { data: job } = useQuery({
    queryKey: courseTranslationJobKey(courseId, language),
    queryFn: async () => {
      const { data } = await ApiClient.api.courseControllerGetTranslationJob(courseId, {
        language,
      });
      return data.data;
    },
    enabled,
    refetchInterval: (query) => (isTranslationJobActive(query.state.data?.status) ? 2000 : false),
  });

  const completedDispatchId = enabled && job?.status === "completed" ? job.dispatchId : undefined;
  useEffect(() => {
    if (completedDispatchId) void invalidateGeneratedTranslationQueries({ courseId, language });
  }, [completedDispatchId, courseId, language]);

  return enabled ? job : undefined;
}
