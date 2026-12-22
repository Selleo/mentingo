import { queryOptions, useQuery } from "@tanstack/react-query";

import { ApiClient } from "../../api-client";

import { COURSE_VERSIONS_QUERY_KEY } from "./useCourseVersionOverview";

import type { GetLearnerCourseVersionHistoryResponse } from "../../generated-api";
import type { SupportedLanguages } from "@repo/shared";

type LearnerCourseVersionHistoryParams = {
  courseId: string;
  studentId: string;
  language: SupportedLanguages;
  enabled?: boolean;
};

export const learnerCourseVersionHistoryQueryOptions = ({
  courseId,
  studentId,
  language,
  enabled = true,
}: LearnerCourseVersionHistoryParams) =>
  queryOptions({
    queryKey: [...COURSE_VERSIONS_QUERY_KEY, "learnerHistory", { courseId, studentId, language }],
    enabled,
    queryFn: async () => {
      const response = await ApiClient.api.courseStatisticsControllerGetLearnerCourseVersionHistory(
        courseId,
        studentId,
        { language },
      );
      return response.data;
    },
    select: (data: GetLearnerCourseVersionHistoryResponse) => data.data,
  });

export function useLearnerCourseVersionHistory(params: LearnerCourseVersionHistoryParams) {
  return useQuery(learnerCourseVersionHistoryQueryOptions(params));
}
