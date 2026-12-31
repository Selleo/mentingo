import { Plus } from "lucide-react";

import { Pagination } from "~/components/Pagination/Pagination";
import { SearchInput } from "~/components/SearchInput/SearchInput";
import { Button } from "~/components/ui/button";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useAiCreatorAvailable } from "~/modules/LiveCreators/useAiCreatorAvailable";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";
import { CompetenciesEmpty, CompetenciesError, CompetenciesLoading } from "../CompetenciesStates";
import { useCompetenciesCatalog } from "../hooks/useCompetenciesCatalog";
import { UNCATEGORIZED_FILTER } from "../utils/competenciesCatalog.utils";

import { CompetenciesCategoryPicker } from "./CompetenciesCategoryPicker";
import { CompetencyCategorySection } from "./CompetencyCategorySection";

import type { CompetenciesCatalogOptions } from "../hooks/competencies-hooks.types";

export type CompetenciesCatalogProps = CompetenciesCatalogOptions;

export function CompetenciesCatalog({ onEdit, onCreate }: CompetenciesCatalogProps) {
  const {
    t,
    search,
    setSearch,
    categoryId,
    setCategoryId,
    page,
    setPage,
    perPage,
    setPerPage,
    hasCategories,
    query,
    groups,
    totalItems,
    hasFilters,
  } = useCompetenciesCatalog();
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
        title={t("competencies.setupSection.emptyCompetenciesTitle")}
        message={t("competencies.setupSection.emptyCompetencies")}
        action={
          <Button onClick={onCreate}>
            <Plus className="mr-2 size-4" aria-hidden="true" />
            {t("competencies.newCompetency")}
          </Button>
        }
      />
    );

  return (
    <div className="flex min-w-0 flex-col gap-mds-24">
      <div className="flex flex-col gap-mds-12 sm:flex-row sm:items-center">
        <SearchInput
          aria-label={t("competencies.searchCatalog")}
          placeholder={t("competencies.searchCatalog")}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          wrapperClassName="w-full sm:max-w-xs"
          className="max-w-none"
        />
        {hasCategories && (
          <CompetenciesCategoryPicker
            label={t("competencies.category")}
            hideLabel
            className="w-full sm:w-56"
            value={categoryId}
            emptyLabel={t("competencies.catalogTable.allCategories")}
            leadingOptions={[
              { value: UNCATEGORIZED_FILTER, label: t("competencies.categories.none") },
            ]}
            onChange={(value) => {
              setCategoryId(value);
              setPage(1);
            }}
          />
        )}
        <Button
          className="sm:ml-auto"
          data-testid={COMPETENCIES_HANDLES.ADD_COMPETENCY}
          onClick={onCreate}
        >
          <Plus className="mr-2 size-4" aria-hidden="true" />
          {t("competencies.newCompetency")}
        </Button>
      </div>
      {groups.length === 0 && (
        <p className="body-sm py-mds-32 text-center text-mds-text-muted">
          {t("competencies.noSearchResults")}
        </p>
      )}
      {groups.map((group) => (
        <CompetencyCategorySection
          key={group.categoryId ?? UNCATEGORIZED_FILTER}
          group={group}
          canEditWithAi={canEditWithAi}
          onEdit={onEdit}
        />
      ))}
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
    </div>
  );
}

export { CompetenciesCatalogEditor } from "./CompetenciesCatalogEditor";
