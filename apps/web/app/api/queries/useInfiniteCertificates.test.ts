import { SUPPORTED_LANGUAGES } from "@repo/shared";

import {
  CERTIFICATES_PAGE_SIZE,
  infiniteCertificatesQueryOptions,
} from "./useInfiniteCertificates";

import type { GetAllCertificatesResponse } from "../generated-api";

const buildPage = (page: number, totalItems: number): GetAllCertificatesResponse => ({
  data: [],
  pagination: { page, perPage: CERTIFICATES_PAGE_SIZE, totalItems },
});

describe("infiniteCertificatesQueryOptions", () => {
  const params = { userId: "user-id", language: SUPPORTED_LANGUAGES.EN };
  const queryOptions = infiniteCertificatesQueryOptions(params);

  it("reports the total from pagination, not the number of loaded certificates", () => {
    const { totalItems } = queryOptions.select({ pages: [buildPage(1, 150)], pageParams: [1] });

    expect(totalItems).toBe(150);
  });

  it.each([
    { page: 1, totalItems: CERTIFICATES_PAGE_SIZE + 1, nextPage: 2 },
    { page: 1, totalItems: CERTIFICATES_PAGE_SIZE, nextPage: undefined },
    { page: 2, totalItems: CERTIFICATES_PAGE_SIZE + 1, nextPage: undefined },
  ])(
    "offers page $nextPage after page $page of $totalItems certificates",
    ({ page, totalItems, nextPage }) => {
      expect(queryOptions.getNextPageParam(buildPage(page, totalItems))).toBe(nextPage);
    },
  );

  it("disables the request when certificate access is denied", () => {
    expect(infiniteCertificatesQueryOptions(params, { enabled: false }).enabled).toBe(false);
  });
});
