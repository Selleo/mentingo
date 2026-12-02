import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { projectCatalogPage, projectCompetencyDraft } from "~/modules/LiveCreators/competencyDraft";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";

import { ApiClient } from "../api-client";

export function useCompetencyCatalog(
  query: NonNullable<
    Parameters<typeof ApiClient.api.competenciesControllerGetCompetencyCatalog>[0]
  >,
  enabled = true,
) {
  const session = useLiveCreator();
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
