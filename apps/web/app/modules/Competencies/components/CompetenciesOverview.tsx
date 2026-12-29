import { LayoutGrid, Users } from "lucide-react";
import { useId } from "react";
import { match } from "ts-pattern";

import { Pagination } from "~/components/Pagination/Pagination";
import { SearchInput } from "~/components/SearchInput/SearchInput";
import { Button } from "~/components/ui/button";
import {
  getSegmentedControlItemClassName,
  segmentedControlClassName,
} from "~/components/ui/segmented-control";
import { cn } from "~/lib/utils";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";
import { CompetenciesEmpty, CompetenciesError, CompetenciesLoading } from "../CompetenciesStates";
import { useCompetenciesOverview } from "../hooks/useCompetenciesOverview";
import { OVERVIEW_VIEWS } from "../utils/competenciesOverview.utils";

import { CompetenciesGettingStarted } from "./CompetenciesGettingStarted";
import { CompetenciesMatrix } from "./CompetenciesMatrix";
import { CompetenciesMatrixLegend } from "./CompetenciesMatrixLegend";
import { CompetenciesOverviewKpis } from "./CompetenciesOverviewKpis";
import { CompetenciesPeopleTable } from "./CompetenciesPeopleTable";
import { CompetenciesReadinessFilters } from "./CompetenciesReadinessFilters";
import { CompetenciesTrackPicker } from "./CompetenciesTrackPicker";

import type { CompetenciesOverviewOptions } from "../hooks/competencies-hooks.types";

export type CompetenciesOverviewProps = CompetenciesOverviewOptions;

export function CompetenciesOverview({
  summary,
  canManage,
  onPersonOpen,
  onSetupStepStart,
}: CompetenciesOverviewProps) {
  const {
    t,
    execute,
    isPending,
    peopleSectionRef,
    search,
    setSearch,
    setTrackFilter,
    statusFilter,
    setStatusFilter,
    view,
    setView,
    page,
    setPage,
    perPage,
    setPerPage,
    tracks,
    activeTrackFilter,
    matrixQuery,
    activeQuery,
    people,
    counts,
    totalItems,
    hasFilters,
    resetPage,
    startSetupStep,
  } = useCompetenciesOverview({ summary, canManage, onPersonOpen, onSetupStepStart });
  const titleId = useId();
  const { title, TitleIcon } = match(view)
    .with(OVERVIEW_VIEWS.MATRIX, () => ({
      title: t("competencies.overview.matrixTitle"),
      TitleIcon: LayoutGrid,
    }))
    .with(OVERVIEW_VIEWS.LIST, () => ({
      title: t("competencies.overview.peopleTitle"),
      TitleIcon: Users,
    }))
    .exhaustive();

  return (
    <div className="flex flex-col gap-6">
      {canManage && <CompetenciesGettingStarted summary={summary} onStepStart={startSetupStep} />}
      <CompetenciesOverviewKpis canManage={canManage} warningDays={summary.warningDays} />
      <section
        ref={peopleSectionRef}
        aria-labelledby={titleId}
        className="flex min-w-0 scroll-mt-6 flex-col gap-mds-16"
      >
        <div className="flex flex-wrap items-center justify-between gap-mds-12">
          <h2
            id={titleId}
            className="flex items-center gap-mds-8 text-base font-bold text-mds-text"
          >
            <TitleIcon className="size-4 text-mds-text-body" aria-hidden />
            {title}
          </h2>
          {view === OVERVIEW_VIEWS.MATRIX && (
            <CompetenciesMatrixLegend showsExpiring={summary.warningDays !== null} />
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            aria-label={t("competencies.searchPeople")}
            placeholder={t("competencies.searchPeople")}
            wrapperClassName="w-full sm:max-w-xs"
            fieldSize="sm"
            className="max-w-none"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              resetPage();
            }}
          />
          {tracks.length > 0 && (
            <div className="w-full sm:w-64">
              <CompetenciesTrackPicker
                label={t("competencies.track")}
                hideLabel
                size="sm"
                value={activeTrackFilter}
                emptyLabel={
                  view === OVERVIEW_VIEWS.LIST ? t("competencies.overview.allTracks") : undefined
                }
                onChange={(value) => {
                  setTrackFilter(value);
                  resetPage();
                }}
              />
            </div>
          )}
          {hasFilters && view === OVERVIEW_VIEWS.LIST && (
            <Button
              variant="ghost"
              size="sm"
              className="self-start sm:self-auto"
              onClick={() => {
                setSearch("");
                setTrackFilter("");
                setStatusFilter(null);
                resetPage();
              }}
            >
              {t("competencies.overview.clearFilters")}
            </Button>
          )}
          <div
            role="tablist"
            aria-label={t("competencies.overview.viewMode")}
            className={cn(segmentedControlClassName, "self-start sm:ml-auto")}
          >
            {Object.values(OVERVIEW_VIEWS).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={view === item}
                data-testid={COMPETENCIES_HANDLES.OVERVIEW_VIEW(item)}
                disabled={item === OVERVIEW_VIEWS.MATRIX && !tracks.length}
                onClick={() => {
                  setView(item);
                  resetPage();
                }}
                className={cn(
                  getSegmentedControlItemClassName(view === item),
                  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-mds-text-muted",
                )}
              >
                {t(`competencies.overview.views.${item}`)}
              </button>
            ))}
          </div>
        </div>
        {view === OVERVIEW_VIEWS.LIST && counts && counts.all > 0 && (
          <CompetenciesReadinessFilters
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            counts={counts}
            resetPage={resetPage}
          />
        )}
        {match(view)
          .with(
            OVERVIEW_VIEWS.MATRIX,
            () =>
              matrixQuery.data && (
                <CompetenciesMatrix matrix={matrixQuery.data} onPersonOpen={onPersonOpen} />
              ),
          )
          .with(OVERVIEW_VIEWS.LIST, () =>
            counts?.all === 0 && !hasFilters ? (
              <CompetenciesEmpty message={t("competencies.noPeople")} />
            ) : (
              <div className="overflow-x-auto">
                <CompetenciesPeopleTable
                  execute={execute}
                  isPending={isPending}
                  tracks={tracks}
                  people={people}
                  canManage={canManage}
                  onPersonOpen={onPersonOpen}
                />
              </div>
            ),
          )
          .exhaustive()}
        {activeQuery.isPending && activeQuery.fetchStatus !== "idle" && (
          <CompetenciesLoading label={t("competencies.loading")} />
        )}
        {activeQuery.isError && (
          <CompetenciesError
            title={t("competencies.serviceError")}
            actionLabel={t("competencies.retry")}
            onRetry={() => void activeQuery.refetch()}
          />
        )}
        {totalItems > 0 && (
          <Pagination
            totalItems={totalItems}
            itemsPerPage={perPage}
            currentPage={page}
            onPageChange={setPage}
            onItemsPerPageChange={(value) => {
              setPerPage(value);
              resetPage();
            }}
          />
        )}
      </section>
    </div>
  );
}

export {
  OVERVIEW_VIEWS,
  STATUS_DOT_CLASS_NAMES,
  STATUS_FILTERS,
  tableHeadClassName,
  type OverviewView,
} from "../utils/competenciesOverview.utils";
