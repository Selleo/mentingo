import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useCompetencyCatalog } from "~/api/queries/useCompetencyCatalog";
import { useCompetencyCategories } from "~/api/queries/useCompetencyCategories";
import { useDebounce } from "~/hooks/useDebounce";
import { usePaginationReducer } from "~/hooks/usePaginationReducer";
import { useRevealCreatorItem } from "~/modules/LiveCreators/useRevealCreatorItem";

import { CATALOG_PAGE_SIZE, groupCompetenciesByCategory } from "../utils/competenciesCatalog.utils";
import { PICKER_PAGE } from "../utils/competenciesPicker.utils";

export function useCompetenciesCatalog() {
  const { t, i18n } = useTranslation();
  const [categoryId, setCategoryId] = useState("");
  const { pagination, setSearch, setPage, setPerPage } = usePaginationReducer({
    perPage: CATALOG_PAGE_SIZE,
  });
  const { search, page, perPage } = pagination;
  const debouncedSearch = useDebounce(search.trim());
  const hasCategories = Boolean(useCompetencyCategories(PICKER_PAGE).data?.pagination.totalItems);
  const query = useCompetencyCatalog(
    {
      page,
      perPage,
      search: debouncedSearch || undefined,
      categoryId: categoryId || undefined,
    },
    true,
    true,
  );
  useRevealCreatorItem("competency", query.data?.data ?? [], () => {
    setSearch("");
    setCategoryId("");
    setPage(1);
  });
  const groups = groupCompetenciesByCategory(query.data?.data ?? [], i18n.language);
  const totalItems = query.data?.pagination.totalItems ?? 0;
  const hasFilters = Boolean(search.trim() || categoryId);

  return {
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
  };
}
