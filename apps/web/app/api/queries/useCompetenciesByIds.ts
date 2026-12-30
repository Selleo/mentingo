import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { chunk } from "lodash-es";

import { projectCatalogPage, projectCompetencyDraft } from "~/modules/LiveCreators/competencyDraft";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";

import { ApiClient } from "../api-client";

/** The API query parser stops reading a list as an array above 20 items and rejects the request. */
const IDS_PER_REQUEST = 20;

/** Resolves any number of competencies by id, including ones from the open AI creator draft. */
export function useCompetenciesByIds(ids: string[]) {
  const session = useLiveCreator();
  return useQuery({
    queryKey: ["competencies", "catalog", "by-ids", ids],
    queryFn: async () => {
      const pages = await Promise.all(
        chunk(ids, IDS_PER_REQUEST).map(
          async (requestIds) =>
            (
              await ApiClient.api.competenciesControllerGetCompetencyCatalog({
                ids: requestIds,
                page: 1,
                perPage: IDS_PER_REQUEST,
              })
            ).data.data.data,
        ),
      );
      return pages.flat();
    },
    select: session
      ? (competencies) =>
          projectCatalogPage(
            { data: competencies, pagination: { totalItems: competencies.length } },
            "competency",
            session.snapshot.items,
            { ids },
            (item, original) => projectCompetencyDraft(item, session.snapshot.items, original),
          ).data
      : undefined,
    enabled: ids.length > 0,
    placeholderData: keepPreviousData,
  });
}
