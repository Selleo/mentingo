import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { projectCatalogPage, projectProfileDraft } from "~/modules/LiveCreators/competencyDraft";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useSavedCompetencyConfiguration } from "~/modules/LiveCreators/useCreatorOriginals";

import { ApiClient } from "../api-client";

export function useCompetencyTracks(
  query: NonNullable<Parameters<typeof ApiClient.api.competenciesControllerGetCompetencyTracks>[0]>,
  enabled = true,
  /** Shows every change of an open AI draft, also from other pages and including removed records. */
  showsAllChanges = false,
) {
  const session = useLiveCreator();
  const changed = useSavedCompetencyConfiguration(
    showsAllChanges && session ? session.snapshot.items : [],
  ).data;
  const saved = showsAllChanges ? (changed?.profiles ?? []) : undefined;
  return useQuery({
    queryKey: ["competencies", "tracks", query],
    queryFn: async () =>
      (await ApiClient.api.competenciesControllerGetCompetencyTracks(query)).data.data,
    select: session
      ? (page) => {
          const projected = projectCatalogPage(
            page,
            "profile",
            session.snapshot.items,
            query,
            projectProfileDraft,
            (row) =>
              !query.competencyId ||
              row.requirements.some(
                (requirement) => requirement.competencyId === query.competencyId,
              ),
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
