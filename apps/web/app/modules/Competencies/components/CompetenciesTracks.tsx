import { Plus } from "lucide-react";

import { Pagination } from "~/components/Pagination/Pagination";
import { SearchInput } from "~/components/SearchInput/SearchInput";
import { Button } from "~/components/ui/button";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useAiCreatorAvailable } from "~/modules/LiveCreators/useAiCreatorAvailable";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";
import { CompetenciesEmpty, CompetenciesError, CompetenciesLoading } from "../CompetenciesStates";
import { useCompetenciesTracks } from "../hooks/useCompetenciesTracks";

import { CompetenciesCompetencyPicker } from "./CompetenciesCompetencyPicker";
import { CompetenciesTrackPeopleDialog } from "./CompetenciesTrackPeopleDialog";
import { CompetencyTrackCard } from "./CompetencyTrackCard";

import type { CompetenciesTracksOptions } from "../hooks/competencies-hooks.types";

export type CompetenciesTracksProps = CompetenciesTracksOptions;

export function CompetenciesTracks({ onEdit, onCreate }: CompetenciesTracksProps) {
  const {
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
  } = useCompetenciesTracks();
  const aiAvailable = useAiCreatorAvailable("competencies");
  const canEditWithAi = !useLiveCreator() && aiAvailable;
  if (query.isPending) return <CompetenciesLoading label={t("competencies.loading")} />;
  if (query.isError)
    return (
      <CompetenciesError
        title={t("competencies.serviceError")}
        actionLabel={t("competencies.retry")}
        onRetry={() => void query.refetch()}
      />
    );
  if (!totalItems && !hasFilters)
    return (
      <CompetenciesEmpty
        title={t("competencies.setupSection.emptyTracksTitle")}
        message={t(
          onCreate
            ? "competencies.setupSection.emptyTracks"
            : "competencies.setupSection.emptyTracksNeedsCompetencies",
        )}
        action={
          onCreate && (
            <Button onClick={onCreate}>
              <Plus className="mr-2 size-4" aria-hidden="true" />
              {t("competencies.newTrack")}
            </Button>
          )
        }
      />
    );

  return (
    <div className="flex min-w-0 flex-col gap-mds-24">
      <div className="flex flex-col gap-mds-12 sm:flex-row sm:items-center">
        <SearchInput
          aria-label={t("competencies.searchTracks")}
          placeholder={t("competencies.searchTracks")}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          wrapperClassName="w-full sm:max-w-xs"
          className="max-w-none"
        />
        {hasCompetencies && (
          <CompetenciesCompetencyPicker
            label={t("competencies.recordKinds.competency")}
            hideLabel
            className="w-full sm:w-56"
            value={competencyId}
            emptyLabel={t("competencies.tracksTable.allCompetencies")}
            onChange={(value) => {
              setCompetencyId(value);
              setPage(1);
            }}
          />
        )}
        {onCreate && (
          <Button
            className="sm:ml-auto"
            data-testid={COMPETENCIES_HANDLES.ADD_TRACK}
            onClick={onCreate}
          >
            <Plus className="mr-2 size-4" aria-hidden="true" />
            {t("competencies.newTrack")}
          </Button>
        )}
      </div>
      {tracks.length === 0 ? (
        <p className="body-sm py-mds-32 text-center text-mds-text-muted">
          {t("competencies.noSearchResults")}
        </p>
      ) : (
        <div className="grid gap-mds-16 md:grid-cols-2 xl:grid-cols-3 xl:group-has-[[data-creator-panel]]/frame:grid-cols-2 3xl:group-has-[[data-creator-panel]]/frame:grid-cols-3">
          {tracks.map((track) => (
            <CompetencyTrackCard
              key={track.id}
              track={track}
              competencies={competencies}
              canEditWithAi={canEditWithAi}
              onEdit={onEdit}
              onAssignPeople={canAssignPeople ? setAssignedTrack : undefined}
            />
          ))}
          {onCreate && (
            <button
              type="button"
              className="flex min-h-52 flex-col items-center justify-center gap-mds-16 rounded-mds-card border border-dashed border-mds-border-strong p-mds-24 text-mds-text-muted transition-colors hover:border-primary-700 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
              onClick={onCreate}
            >
              <span className="flex size-12 items-center justify-center rounded-full bg-primary-100 text-primary-700">
                <Plus className="size-5" aria-hidden="true" />
              </span>
              <span className="body-sm-md">{t("competencies.newTrack")}</span>
            </button>
          )}
        </div>
      )}
      {totalItems > 0 && (
        <Pagination
          totalItems={totalItems}
          itemsPerPage={perPage}
          currentPage={page}
          onPageChange={setPage}
          onItemsPerPageChange={(value) => {
            setPerPage(value);
            setPage(1);
          }}
        />
      )}
      {assignedTrack && (
        <CompetenciesTrackPeopleDialog
          track={assignedTrack}
          onClose={() => setAssignedTrack(null)}
        />
      )}
    </div>
  );
}

export { CompetenciesTrackEditor } from "./CompetenciesTrackEditor";
