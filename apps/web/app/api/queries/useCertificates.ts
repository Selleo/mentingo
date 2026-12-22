import { requireDefined } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "../api-client";

import type { GetCertificateResponse } from "../generated-api";
import type { SupportedLanguages } from "@repo/shared";
import type { CertificateType } from "~/types/certificate";

type CertificateQueryParams = {
  userId?: string;
  courseId?: string;
  language?: SupportedLanguages;
  enabled?: boolean;
};

export const getCertificatesQueryKey = (userId: string) => ["certificates", userId];

export const certificateQueryOptions = (params: CertificateQueryParams) => ({
  queryKey: ["certificate", params.userId, params.courseId, { language: params.language }],
  enabled: !!params.userId && !!params.courseId && params.enabled !== false,
  queryFn: async () => {
    const response = await ApiClient.api.certificatesControllerGetCertificate({
      userId: params.userId,
      courseId: requireDefined(params.courseId, "Certificate query requires a course id"),
      language: params.language,
    });
    return response.data;
  },
  select: (data: GetCertificateResponse): CertificateType | null => data,
});

export function useCertificate(params: CertificateQueryParams) {
  return useQuery(certificateQueryOptions(params));
}
