import { useQuery } from "@tanstack/react-query";
import { chunk } from "lodash-es";

import { ApiClient } from "~/api/api-client";

/** The API query parser stops reading a list as an array above 20 items and rejects the request. */
const IDS_PER_REQUEST = 20;

const loadByIds = async <Row>(ids: string[], load: (ids: string[]) => Promise<Row[]>) =>
  (await Promise.all(chunk(ids, IDS_PER_REQUEST).map(load))).flat();

type OriginalIds = { categories: string[]; competencies: string[]; profiles: string[] };

/** Saved competency configuration behind a draft, without the draft projected onto it. */
export function useCompetencyOriginals(ids: OriginalIds) {
  return useQuery({
    queryKey: ["competencies", "creator-originals", ids],
    enabled: ids.categories.length + ids.competencies.length + ids.profiles.length > 0,
    queryFn: async () => {
      const page = { page: 1, perPage: IDS_PER_REQUEST };
      const [categories, competencies, profiles] = await Promise.all([
        loadByIds(
          ids.categories,
          async (requested) =>
            (
              await ApiClient.api.competenciesControllerGetCompetencyCategories({
                ...page,
                ids: requested,
              })
            ).data.data.data,
        ),
        loadByIds(
          ids.competencies,
          async (requested) =>
            (
              await ApiClient.api.competenciesControllerGetCompetencyCatalog({
                ...page,
                ids: requested,
              })
            ).data.data.data,
        ),
        loadByIds(
          ids.profiles,
          async (requested) =>
            (
              await ApiClient.api.competenciesControllerGetCompetencyTracks({
                ...page,
                ids: requested,
              })
            ).data.data.data,
        ),
      ]);
      return { categories, competencies, profiles };
    },
  });
}
