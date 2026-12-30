import { useNavigate, useSearchParams } from "@remix-run/react";
import { AI_THREAD_STATUSES, AI_THREAD_TYPES } from "@repo/shared";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { parseISO } from "date-fns";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useAdminAiThreads } from "~/api/queries/admin/useAdminAiThreads";
import {
  type ActiveTableFilter,
  DataTable,
  DataTableCard,
  DataTableEmptyState,
  DataTablePagination,
  DataTableToolbar,
  useClampedPage,
} from "~/components/DataTable";
import { DateFilter, getDateLabel } from "~/components/DateFilter/DateFilter";
import { OptionPicker } from "~/components/OptionPicker/OptionPicker";
import { Button } from "~/components/ui/button";
import { useUrlTableState } from "~/hooks/useUrlTableState";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { getDateLocale } from "~/utils/getDateLocale";

import { AI_CONVERSATIONS_HANDLES } from "../../../../e2e/data/ai-conversations/handles";

import { getAiConversationPath, getAiConversationsColumns } from "./aiConversations.columns";
import {
  dateBoundary,
  readConversationFilters,
  removeLegacyConversationFilters,
} from "./aiConversations.utils";

const FILTER_PARAMS = { TYPE: "type", STATUS: "status", FROM: "from", TO: "to" } as const;
const FILTER_KEYS = Object.values(FILTER_PARAMS);
const ANY_VALUE = "__all__";

const isThreadType = (value: string) =>
  Object.values(AI_THREAD_TYPES).some((threadType) => threadType === value);

const LISTED_STATUSES = [
  AI_THREAD_STATUSES.ACTIVE,
  AI_THREAD_STATUSES.COMPLETED,
  AI_THREAD_STATUSES.ARCHIVED,
];

const isListedStatus = (value: string) => LISTED_STATUSES.some((status) => status === value);
const isDateParam = (value: string) => dateBoundary(value) !== undefined;

export function AiConversationsTable() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const [rawSearchParams] = useSearchParams();
  const searchParams = removeLegacyConversationFilters(rawSearchParams);
  const listSearch = searchParams.size ? `?${searchParams.toString()}` : "";

  const tableState = useUrlTableState({
    filterKeys: FILTER_KEYS,
    filterValidators: {
      [FILTER_PARAMS.TYPE]: isThreadType,
      [FILTER_PARAMS.STATUS]: isListedStatus,
      [FILTER_PARAMS.FROM]: isDateParam,
      [FILTER_PARAMS.TO]: isDateParam,
    },
  });
  const { filters, setFilter } = tableState;

  const { data, isPending, isFetching, isError, refetch } = useAdminAiThreads(
    readConversationFilters(searchParams, language),
  );

  useClampedPage({
    page: tableState.page,
    perPage: tableState.perPage,
    totalItems: data?.pagination.totalItems,
    setPage: tableState.setPage,
  });

  const dateLocale = getDateLocale(i18n.language);
  const typeOptions = [
    { id: ANY_VALUE, label: t("aiConversations.allTypes") },
    ...Object.values(AI_THREAD_TYPES).map((threadType) => ({
      id: threadType,
      label: t(`aiConversations.types.${threadType}`),
    })),
  ];
  const statusOptions = [
    { id: ANY_VALUE, label: t("aiConversations.allStatuses") },
    ...LISTED_STATUSES.map((status) => ({
      id: status,
      label: t(`aiConversations.statuses.${status}`),
    })),
  ];

  const filterLabels = {
    [FILTER_PARAMS.TYPE]: {
      label: t("aiConversations.type"),
      value: typeOptions.find(({ id }) => id === filters.type)?.label,
    },
    [FILTER_PARAMS.STATUS]: {
      label: t("aiConversations.status"),
      value: statusOptions.find(({ id }) => id === filters.status)?.label,
    },
    [FILTER_PARAMS.FROM]: {
      label: t("aiConversations.from"),
      value: getDateLabel(filters.from, "", dateLocale),
    },
    [FILTER_PARAMS.TO]: {
      label: t("aiConversations.to"),
      value: getDateLabel(filters.to, "", dateLocale),
    },
  };
  const activeFilters: ActiveTableFilter[] = FILTER_KEYS.flatMap((filterKey) => {
    const { label, value } = filterLabels[filterKey];
    if (!filters[filterKey] || !value) return [];

    return [{ id: filterKey, label, value, onRemove: () => setFilter(filterKey, undefined) }];
  });

  const columns = useMemo(
    () => getAiConversationsColumns({ t, language: i18n.language, search: listSearch }),
    [t, i18n.language, listSearch],
  );
  const table = useReactTable({
    getRowId: (thread) => thread.id,
    data: data?.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const hasFilters = tableState.activeFilterCount > 0;

  const renderEmptyState = () => {
    if (isPending)
      return (
        <p role="status" className="py-mds-48 text-center text-sm text-mds-text-muted">
          {t("aiConversations.loading")}
        </p>
      );

    return (
      <DataTableEmptyState
        title={hasFilters ? t("aiConversations.noMatches") : t("aiConversations.empty")}
        description={hasFilters ? undefined : t("aiConversations.description")}
        onResetFilters={hasFilters ? tableState.resetFilters : undefined}
      />
    );
  };

  return (
    <DataTableCard>
      <DataTableToolbar
        searchValue={tableState.searchInput}
        onSearchChange={tableState.setSearchInput}
        searchPlaceholder={t("aiConversations.search")}
        searchTestId={AI_CONVERSATIONS_HANDLES.SEARCH}
        activeFilters={activeFilters}
        canResetFilters={hasFilters}
        onResetFilters={tableState.resetFilters}
      >
        <OptionPicker
          label={t("aiConversations.type")}
          placeholder={t("aiConversations.allTypes")}
          className="w-full sm:w-44"
          options={typeOptions}
          selectedIds={[filters.type ?? ANY_VALUE]}
          onToggle={({ id }) => setFilter(FILTER_PARAMS.TYPE, id === ANY_VALUE ? undefined : id)}
        />
        <OptionPicker
          label={t("aiConversations.status")}
          placeholder={t("aiConversations.allStatuses")}
          className="w-full sm:w-44"
          options={statusOptions}
          selectedIds={[filters.status ?? ANY_VALUE]}
          onToggle={({ id }) => setFilter(FILTER_PARAMS.STATUS, id === ANY_VALUE ? undefined : id)}
        />
        <DateFilter
          value={filters.from}
          placeholder={t("aiConversations.from")}
          calendarLocale={dateLocale}
          maxDate={filters.to ? parseISO(filters.to) : undefined}
          onChange={(from) => setFilter(FILTER_PARAMS.FROM, from)}
        />
        <DateFilter
          value={filters.to}
          placeholder={t("aiConversations.to")}
          calendarLocale={dateLocale}
          minDate={filters.from ? parseISO(filters.from) : undefined}
          onChange={(to) => setFilter(FILTER_PARAMS.TO, to)}
        />
      </DataTableToolbar>

      {isError ? (
        <div role="alert" className="py-mds-48 text-center text-sm text-mds-text-body">
          <p>{t("aiConversations.listError")}</p>
          <Button variant="outline" className="mt-mds-12" onClick={() => void refetch()}>
            {t("aiConversations.retry")}
          </Button>
        </div>
      ) : (
        <DataTable
          table={table}
          isRefreshing={isFetching && !isPending}
          onRowClick={(row) => navigate(getAiConversationPath(row.original.id, listSearch))}
          testId={AI_CONVERSATIONS_HANDLES.LIST}
          emptyState={renderEmptyState()}
        />
      )}

      <DataTablePagination
        totalItems={data?.pagination.totalItems}
        itemsPerPage={tableState.perPage}
        currentPage={tableState.page}
        onPageChange={tableState.setPage}
        onItemsPerPageChange={tableState.setPerPage}
      />
    </DataTableCard>
  );
}
