import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { projectCatalogPage, projectCategoryDraft } from "~/modules/LiveCreators/competencyDraft";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useSavedCompetencyConfiguration } from "~/modules/LiveCreators/useCreatorOriginals";

import { ApiClient } from "../api-client";

export function useCompetencyCategories(
  query: NonNullable<
    Parameters<typeof ApiClient.api.competenciesControllerGetCompetencyCategories>[0]
  >,
  enabled = true,
  /** Shows every change of an open AI draft, also from other pages and including removed records. */
  showsAllChanges = false,
) {
  const session = useLiveCreator();
  const changed = useSavedCompetencyConfiguration(
    showsAllChanges && session ? session.snapshot.items : [],
  ).data;
  const saved = showsAllChanges ? (changed?.categories ?? []) : undefined;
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
            undefined,
            saved,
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
