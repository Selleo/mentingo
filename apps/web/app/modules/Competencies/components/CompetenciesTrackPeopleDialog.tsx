import { useId } from "react";
import { useTranslation } from "react-i18next";

import { useExecuteCompetenciesCommand } from "~/api/mutations/useExecuteCompetenciesCommand";
import { useCompetenciesConfiguration } from "~/api/queries/useCompetenciesConfiguration";
import { useCompetencyPeople } from "~/api/queries/useCompetencyPeople";
import { Pagination, PAGINATION_VARIANTS } from "~/components/Pagination/Pagination";
import { SearchInput } from "~/components/SearchInput/SearchInput";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { useDebounce } from "~/hooks/useDebounce";
import { usePaginationReducer } from "~/hooks/usePaginationReducer";

import { CompetenciesError, CompetenciesLoading } from "../CompetenciesStates";
import { formatTrackNames } from "../utils/competenciesOverview.utils";

import { CompetenciesPersonAvatar } from "./CompetenciesPersonAvatar";

import type { CompetencyPersonTrack, CompetencyTrackItem } from "../competencies.types";

const PEOPLE_PER_PAGE = 10;

type CompetenciesTrackPeopleDialogProps = {
  track: CompetencyTrackItem;
  onClose: () => void;
};

/** Assigns one competency profile to many people. Every change is saved at once. */
export function CompetenciesTrackPeopleDialog({
  track,
  onClose,
}: CompetenciesTrackPeopleDialogProps) {
  const { t } = useTranslation();
  const fieldId = useId();
  const { pagination, setSearch, setPage } = usePaginationReducer({ perPage: PEOPLE_PER_PAGE });
  const { search, page } = pagination;
  const debouncedSearch = useDebounce(search.trim());
  const maxTracks = useCompetenciesConfiguration().data?.maxTracksPerPerson;
  const { mutate: execute, isPending: isSaving } = useExecuteCompetenciesCommand();
  const { data, isPending, isError, refetch } = useCompetencyPeople({
    page,
    perPage: PEOPLE_PER_PAGE,
    search: debouncedSearch || undefined,
  });

  const toggle = (subjectId: string, tracks: CompetencyPersonTrack[]) => {
    const otherIds = tracks.map(({ id }) => id).filter((id) => id !== track.id);
    const isAssigned = otherIds.length < tracks.length;
    execute({
      operation: "assign_tracks",
      subjectId,
      trackIds: isAssigned ? otherIds : [...otherIds, track.id],
    });
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[85dvh] max-w-xl flex-col">
        <DialogHeader>
          <DialogTitle>{t("competencies.assignPeople")}</DialogTitle>
          <DialogDescription>
            {t("competencies.assignPeopleDescription", { name: track.name })}
          </DialogDescription>
        </DialogHeader>
        <SearchInput
          aria-label={t("competencies.searchPeople")}
          placeholder={t("competencies.searchPeople")}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          wrapperClassName="w-full shrink-0"
          className="max-w-none"
        />
        {isPending && <CompetenciesLoading label={t("competencies.loading")} />}
        {isError && (
          <CompetenciesError
            title={t("competencies.serviceError")}
            actionLabel={t("competencies.retry")}
            onRetry={() => void refetch()}
          />
        )}
        {data && (
          <>
            <ul className="min-h-0 flex-1 divide-y divide-mds-border overflow-y-auto">
              {data.data.map(({ id, name, tracks, profilePictureUrl }) => {
                const isAssigned = tracks.some((item) => item.id === track.id);
                const isFull = !isAssigned && maxTracks !== undefined && tracks.length >= maxTracks;
                return (
                  <li key={id} className="flex items-center gap-mds-12 py-mds-12 pl-mds-4">
                    <Checkbox
                      id={`${fieldId}-${id}`}
                      checked={isAssigned}
                      disabled={isSaving || isFull}
                      onCheckedChange={() => toggle(id, tracks)}
                    />
                    <label
                      htmlFor={`${fieldId}-${id}`}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-mds-12"
                    >
                      <CompetenciesPersonAvatar name={name} profilePictureUrl={profilePictureUrl} />
                      <span className="flex min-w-0 flex-col">
                        <span className="body-sm-md truncate text-mds-text">{name}</span>
                        <span className="details text-mds-text-muted">
                          {isFull
                            ? t("competencies.trackLimitReached", { count: maxTracks })
                            : formatTrackNames(tracks) || t("competencies.noTrack")}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
              {!data.data.length && (
                <li className="body-sm py-mds-32 text-center text-mds-text-muted">
                  {t("competencies.noSearchResults")}
                </li>
              )}
            </ul>
            {data.pagination.totalItems > 0 && (
              <Pagination
                variant={PAGINATION_VARIANTS.COMPACT}
                className="shrink-0"
                totalItems={data.pagination.totalItems}
                itemsPerPage={PEOPLE_PER_PAGE}
                currentPage={page}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
