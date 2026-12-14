import { requireDefined } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "../api-client";

import type { GetLearningPathCertificateResponse } from "../generated-api";
import type { SupportedLanguages } from "@repo/shared";
import type { CertificateType } from "~/types/certificate";

type LearningPathCertificateQueryParams = {
  userId?: string;
  learningPathId?: string;
  language?: SupportedLanguages;
};

export const learningPathCertificateQueryOptions = (
  params: LearningPathCertificateQueryParams,
) => ({
  queryKey: [
    "learning-path-certificate",
    params.userId,
    params.learningPathId,
    { language: params.language },
  ],
  enabled: !!params.userId && !!params.learningPathId,
  queryFn: async () => {
    const response =
      await ApiClient.api.learningPathCertificateControllerGetLearningPathCertificate({
        userId: params.userId,
        learningPathId: requireDefined(
          params.learningPathId,
          "Learning path certificate query requires a learning path id",
        ),
        language: params.language,
      });
    return response.data;
  },
  select: (data: GetLearningPathCertificateResponse): CertificateType | null => data,
});

export function useLearningPathCertificate(params: LearningPathCertificateQueryParams) {
  return useQuery(learningPathCertificateQueryOptions(params));
}
