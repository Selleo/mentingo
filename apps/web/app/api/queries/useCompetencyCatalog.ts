import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { projectCatalogPage, projectCompetencyDraft } from "~/modules/LiveCreators/competencyDraft";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useSavedCompetencyConfiguration } from "~/modules/LiveCreators/useCreatorOriginals";

import { ApiClient } from "../api-client";

export function useCompetencyCatalog(
  query: NonNullable<
    Parameters<typeof ApiClient.api.competenciesControllerGetCompetencyCatalog>[0]
  >,
  enabled = true,
  /** Shows every change of an open AI draft, also from other pages and including removed records. */
  showsAllChanges = false,
) {
  const session = useLiveCreator();
  const changed = useSavedCompetencyConfiguration(
    showsAllChanges && session ? session.snapshot.items : [],
  ).data;
  const saved = showsAllChanges ? (changed?.competencies ?? []) : undefined;
  return useQuery({
    queryKey: ["competencies", "catalog", query],
    queryFn: async () =>
      (await ApiClient.api.competenciesControllerGetCompetencyCatalog(query)).data.data,
    select: session
      ? (page) => {
          const projected = projectCatalogPage(
            page,
            "competency",
            session.snapshot.items,
            query,
            (item, original) => projectCompetencyDraft(item, session.snapshot.items, original),
            (row) =>
              (!query.categoryId || row.categoryId === query.categoryId) &&
              (query.archived === undefined || row.archived === (query.archived === "true")),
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
