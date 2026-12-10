import { useNavigate, useSearchParams } from "@remix-run/react";
import { ACCESS_GUARD, PERMISSIONS } from "@repo/shared";
import { useState, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useCreateNews } from "~/api/mutations";
import { useDraftNewsList, useNewsList } from "~/api/queries";
import { Icon } from "~/components/Icon";
import { PageWrapper } from "~/components/PageWrapper";
import { Pagination } from "~/components/Pagination/Pagination";
import { Button } from "~/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { ContentAccessGuard } from "~/Guards/AccessGuard";
import { usePermissions } from "~/hooks/usePermissions";

import { NEWS_PAGE_HANDLES } from "../../../e2e/data/news/handles";
import Loader from "../common/Loader/Loader";
import { useLanguageStore } from "../Dashboard/Settings/Language/LanguageStore";

import NewsItem from "./NewsItem";
import { ITEMS_ON_FIRST_PAGE, ITEMS_ON_OTHER_PAGES } from "./utils";

const getPageItemRange = (currentPage: number, totalItems: number) => {
  const hasItems = totalItems > 0;
  if (!hasItems) return { startItem: 0, endItem: 0 };

  if (currentPage === 1) {
    return { startItem: 1, endItem: Math.min(ITEMS_ON_FIRST_PAGE, totalItems) };
  }

  return {
    startItem: ITEMS_ON_FIRST_PAGE + (currentPage - 2) * ITEMS_ON_OTHER_PAGES + 1,
    endItem: Math.min(ITEMS_ON_FIRST_PAGE + (currentPage - 1) * ITEMS_ON_OTHER_PAGES, totalItems),
  };
};

function NewsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const parsePageParam = useCallback(() => {
    const pageParam = Number(searchParams.get("page"));
    return Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
  }, [searchParams]);

  const [currentPage, setCurrentPage] = useState<number>(() => parsePageParam());
  const [statusFilter, setStatusFilter] = useState<"published" | "draft">("published");
  const { hasAccess: canManageNews } = usePermissions({
    required: [PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN],
  });
  const isDraftTab = canManageNews && statusFilter === "draft";

  const { mutateAsync: createNews } = useCreateNews();
  const { language } = useLanguageStore();
  const fallbackItemsPerPage = currentPage === 1 ? ITEMS_ON_FIRST_PAGE : ITEMS_ON_OTHER_PAGES;
  const { data: newsList, isLoading: isLoadingPublishedNewsList } = useNewsList({
    language,
    page: currentPage,
    perPage: fallbackItemsPerPage,
  });
  const { data: draftNewsList, isLoading: isLoadingDraftNewsList } = useDraftNewsList(
    { language, page: currentPage, perPage: fallbackItemsPerPage },
    { enabled: isDraftTab },
  );
  const currentNewsList = isDraftTab ? draftNewsList : newsList;
  const displayedNews = useMemo(() => currentNewsList?.data ?? [], [currentNewsList]);
  const totalItems = currentNewsList?.pagination?.totalItems ?? displayedNews.length;
  const itemsPerPage = currentNewsList?.pagination?.perPage ?? fallbackItemsPerPage;

  const remainingAfterFirst = Math.max(totalItems - ITEMS_ON_FIRST_PAGE, 0);
  const extraPages = Math.ceil(remainingAfterFirst / ITEMS_ON_OTHER_PAGES);
  const totalPages = totalItems > 0 ? 1 + extraPages : 1;
  const { startItem, endItem } = getPageItemRange(currentPage, totalItems);

  const changePage = (newPage: number) => {
    const clamped = Math.min(Math.max(newPage, 1), totalPages);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("page", String(clamped));
    setSearchParams(nextParams);
    setCurrentPage(clamped);
  };

  const createEmptyNews = useCallback(async () => {
    await createNews(
      { language },
      {
        onSuccess: (data) => {
          navigate("/news/add", {
            state: {
              createdNewsId: data.data.id,
            },
          });
        },
      },
    );
  }, [createNews, language, navigate]);

  const renderNewsContent = useCallback(() => {
    const pageNews = displayedNews ?? [];

    if (currentPage === 1) {
      const [firstNews, ...moreNews] = pageNews ?? [];

      return (
        <>
          <div className="flex items-center justify-between pb-10">
            <h1 className="h4" data-testid={NEWS_PAGE_HANDLES.HEADING}>
              {t("newsView.header")}
            </h1>
            <div className="flex items-center gap-3">
              {canManageNews && (
                <Select
                  value={statusFilter}
                  onValueChange={(value) => {
                    const next = value as "published" | "draft";
                    setStatusFilter(next);
                    const nextParams = new URLSearchParams(searchParams);
                    nextParams.set("page", "1");
                    setSearchParams(nextParams);
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-48"
                    data-testid={NEWS_PAGE_HANDLES.STATUS_FILTER}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      value="published"
                      data-testid={NEWS_PAGE_HANDLES.statusFilterOption("published")}
                    >
                      {t("newsView.status.publishedMany")}
                    </SelectItem>
                    <SelectItem
                      value="draft"
                      data-testid={NEWS_PAGE_HANDLES.statusFilterOption("draft")}
                    >
                      {t("newsView.status.draftMany")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}
              {canManageNews && (
                <Button
                  data-testid={NEWS_PAGE_HANDLES.CREATE_BUTTON}
                  variant="outline"
                  size="icon"
                  onClick={createEmptyNews}
                >
                  <Icon name="Plus" className="size-4" />
                </Button>
              )}
            </div>
          </div>

          {firstNews || moreNews.length ? (
            <div data-testid={NEWS_PAGE_HANDLES.ITEM_LIST}>
              <NewsItem {...firstNews} isBig className="mb-6" />

              {moreNews.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6 mb-6">
                  {moreNews.map((news: (typeof displayedNews)[number]) => (
                    <NewsItem key={news.id} {...news} />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-center h-full">
              <h3 className="body-base-md">{t("newsView.notFound")}</h3>
            </div>
          )}
        </>
      );
    }

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6 mb-6">
        {pageNews?.map((news: (typeof displayedNews)[number]) => (
          <NewsItem key={news.id} {...news} />
        ))}
      </div>
    );
  }, [
    displayedNews,
    currentPage,
    t,
    statusFilter,
    searchParams,
    setSearchParams,
    createEmptyNews,
    canManageNews,
  ]);

  const isLoadingNewsList = isDraftTab ? isLoadingDraftNewsList : isLoadingPublishedNewsList;

  return (
    <ContentAccessGuard type={ACCESS_GUARD.UNREGISTERED_NEWS_ACCESS}>
      {isLoadingNewsList ? (
        <div className="flex items-center justify-center h-full">
          <Loader />
        </div>
      ) : (
        <PageWrapper
          data-testid={NEWS_PAGE_HANDLES.PAGE}
          breadcrumbs={[
            {
              title: t("adminUsersView.breadcrumbs.news"),
              href: "/news",
            },
          ]}
          className="flex flex-col"
        >
          {renderNewsContent()}

          {totalItems > ITEMS_ON_FIRST_PAGE && (
            <Pagination
              className="border-t"
              totalItems={totalItems}
              overrideTotalPages={totalPages}
              startItemOverride={startItem}
              endItemOverride={endItem}
              itemsPerPage={itemsPerPage as 7}
              currentPage={currentPage}
              canChangeItemsPerPage={false}
              onPageChange={changePage}
            />
          )}
        </PageWrapper>
      )}
    </ContentAccessGuard>
  );
}

export default NewsPage;
