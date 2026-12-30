import { useInfiniteQuery } from "@tanstack/react-query";

import { ApiClient } from "../api-client";

import { getCertificatesQueryKey } from "./useCertificates";

import type { GetAllCertificatesResponse } from "../generated-api";
import type { SupportedLanguages } from "@repo/shared";
import type { InfiniteData } from "@tanstack/react-query";
import type { CertificateType } from "~/types/certificate";

export const CERTIFICATES_PAGE_SIZE = 12;

const NEWEST_FIRST_SORT = "-createdAt";

type InfiniteCertificatesParams = {
  userId: string;
  language: SupportedLanguages;
};

type QueryOptions = {
  enabled?: boolean;
};

export const infiniteCertificatesQueryOptions = (
  { userId, language }: InfiniteCertificatesParams,
  { enabled = true }: QueryOptions = {},
) => ({
  queryKey: [...getCertificatesQueryKey(userId), "infinite", { language }],
  queryFn: async ({ pageParam }: { pageParam: number }) => {
    const response = await ApiClient.api.certificatesControllerGetAllCertificates({
      userId,
      language,
      page: pageParam,
      perPage: CERTIFICATES_PAGE_SIZE,
      sort: NEWEST_FIRST_SORT,
    });

    return response.data;
  },
  getNextPageParam: ({ pagination }: GetAllCertificatesResponse) => {
    const loadedItems = pagination.page * pagination.perPage;

    return loadedItems < pagination.totalItems ? pagination.page + 1 : undefined;
  },
  initialPageParam: 1,
  select: ({ pages }: InfiniteData<GetAllCertificatesResponse>) => ({
    certificates: pages.flatMap(({ data }): CertificateType[] => data),
    totalItems: pages[0]?.pagination.totalItems ?? 0,
  }),
  enabled: enabled && Boolean(userId),
});

export function useInfiniteCertificates(
  params: InfiniteCertificatesParams,
  options?: QueryOptions,
) {
  return useInfiniteQuery(infiniteCertificatesQueryOptions(params, options));
}
