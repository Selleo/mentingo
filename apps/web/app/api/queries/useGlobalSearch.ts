import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguages,
  type GlobalSearchMode,
  GLOBAL_SEARCH_MODES,
} from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { ApiClient } from "../api-client";

import type { QueryFunctionContext } from "@tanstack/react-query";

type GlobalSearchParams = {
  searchQuery: string;
  language?: SupportedLanguages;
  mode?: GlobalSearchMode;
};

type QueryOptions = {
  enabled?: boolean;
};

export const GLOBAL_SEARCH_QUERY_KEY = ["global-search"];

export const globalSearchQueryOptions = (
  searchParams: GlobalSearchParams,
  options: QueryOptions = { enabled: true },
) => ({
  queryKey: [...GLOBAL_SEARCH_QUERY_KEY, searchParams],
  queryFn: async ({ signal }: QueryFunctionContext) => {
    const response = await ApiClient.api.globalSearchControllerSearch(
      {
        searchQuery: searchParams.searchQuery,
        mode: searchParams.mode ?? GLOBAL_SEARCH_MODES.KEYWORD,
        language: searchParams.language ?? SUPPORTED_LANGUAGES.EN,
      },
      { signal },
    );

    return response.data.data;
  },
  ...options,
});

export function useGlobalSearch(searchParams: GlobalSearchParams, options?: QueryOptions) {
  const search = useQuery({
    ...globalSearchQueryOptions(searchParams, options),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const { data, dataUpdatedAt } = search;
  const { searchQuery, language, mode } = searchParams;
  const empty =
    options?.enabled !== false &&
    search.isSuccess &&
    data !== undefined &&
    !search.isFetching &&
    !data.results.length &&
    !data.users.length &&
    !data.groups.length &&
    !data.categories.length;

  // Video transcripts enter the index on a minute schedule. Recheck only keywords
  // while an empty search stays open, without repeating a paid hybrid search.
  const { data: indexed, refetch } = useQuery({
    ...globalSearchQueryOptions({ searchQuery, language, mode: GLOBAL_SEARCH_MODES.KEYWORD }),
    queryKey: [...GLOBAL_SEARCH_QUERY_KEY, searchParams, "index-refresh", dataUpdatedAt],
    enabled: false,
    retry: false,
    gcTime: 0,
  });
  const found = Boolean(indexed?.results.length);
  useEffect(() => {
    if (!empty || found) return;
    const timers = [15000, 35000, 65000].map((delay) =>
      window.setTimeout(() => {
        if (!document.hidden) void refetch();
      }, delay),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [empty, found, searchQuery, language, mode, dataUpdatedAt, refetch]);

  if (empty && indexed?.results.length) {
    return { ...search, data: { ...data, results: indexed.results } };
  }
  return search;
}
