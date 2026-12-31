import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useCompetenciesByIds } from "~/api/queries/useCompetenciesByIds";
import { useCompetencyCatalog } from "~/api/queries/useCompetencyCatalog";
import { useCompetencyTracks } from "~/api/queries/useCompetencyTracks";
import { useDebounce } from "~/hooks/useDebounce";
import { usePaginationReducer } from "~/hooks/usePaginationReducer";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useRevealCreatorItem } from "~/modules/LiveCreators/useRevealCreatorItem";

import { PICKER_PAGE } from "../utils/competenciesPicker.utils";

import type { CompetencyTrackItem } from "../competencies.types";

export function useCompetenciesTracks() {
  const { t } = useTranslation();
  const [competencyId, setCompetencyId] = useState("");
  const [assignedTrack, setAssignedTrack] = useState<CompetencyTrackItem | null>(null);
  // Profiles in an open AI draft are not saved yet, so nobody can hold them.
  const canAssignPeople = !useLiveCreator();
  const { pagination, setSearch, setPage, setPerPage } = usePaginationReducer({ perPage: 20 });
  const { search, page, perPage } = pagination;
  const debouncedSearch = useDebounce(search.trim());
  const hasCompetencies = Boolean(useCompetencyCatalog(PICKER_PAGE).data?.pagination.totalItems);
  const query = useCompetencyTracks(
    {
      page,
      perPage,
      search: debouncedSearch || undefined,
      competencyId: competencyId || undefined,
    },
    true,
    true,
  );
  const tracks = query.data?.data ?? [];
  useRevealCreatorItem("profile", tracks, () => {
    setSearch("");
    setCompetencyId("");
    setPage(1);
  });
  const requiredIds = [
    ...new Set(
      tracks.flatMap((track) => track.requirements.map(({ competencyId }) => competencyId)),
    ),
  ].sort();
  const requiredCompetencies = useCompetenciesByIds(requiredIds).data ?? [];
  const competencies = new Map(
    requiredCompetencies.map((competency) => [competency.id, competency]),
  );
  const totalItems = query.data?.pagination.totalItems ?? 0;
  const hasFilters = Boolean(search.trim() || competencyId);

  return {
    t,
    search,
    setSearch,
    competencyId,
    setCompetencyId,
    page,
    setPage,
    perPage,
    setPerPage,
    hasCompetencies,
    competencies,
    query,
    tracks,
    totalItems,
    hasFilters,
    canAssignPeople,
    assignedTrack,
    setAssignedTrack,
  };
}
