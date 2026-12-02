import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { projectCatalogPage, projectCategoryDraft } from "~/modules/LiveCreators/competencyDraft";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";

import { ApiClient } from "../api-client";

export function useCompetencyCategories(
  query: NonNullable<
    Parameters<typeof ApiClient.api.competenciesControllerGetCompetencyCategories>[0]
  >,
  enabled = true,
) {
  const session = useLiveCreator();
  return useQuery({
    queryKey: ["competencies", "categories", query],
    queryFn: async () =>
      (await ApiClient.api.competenciesControllerGetCompetencyCategories(query)).data.data,
    select: session
      ? (page) => {
          const projected = projectCatalogPage(
            page,
            "category",
            session.snapshot.items,
            query,
            projectCategoryDraft,
          );
          return {
            ...page,
            data: projected.data,
            pagination: { ...page.pagination, ...projected.pagination },
          };
        }
      : undefined,
    enabled,
    placeholderData: keepPreviousData,
  });
}
