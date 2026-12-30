import { Link } from "@remix-run/react";
import { Archive, ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SearchInput } from "~/components/SearchInput/SearchInput";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { ASSISTANT_HANDLES } from "../../../../e2e/data/assistant/handles";
import { ASSISTANT_THREAD_PERIODS, groupAssistantThreads } from "../groupAssistantThreads";

import type { AssistantThread } from "../assistant.types";

type AssistantThreadListProps = {
  threads: AssistantThread[];
  selectedId?: string;
  search: string;
  onSearch: (value: string) => void;
  archived: boolean;
  onArchived: (value: boolean) => void;
  onNavigate: () => void;
  loading: boolean;
  error: boolean;
  /** Left out when another retry on the page already covers the history. */
  onRetry?: () => void;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
};

export function AssistantThreadList({
  threads,
  selectedId,
  search,
  onSearch,
  archived,
  onArchived,
  onNavigate,
  loading,
  error,
  onRetry,
  hasMore,
  loadingMore,
  onLoadMore,
}: AssistantThreadListProps) {
  const { t, i18n } = useTranslation();
  const ToggleIcon = archived ? ArrowLeft : Archive;

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid={ASSISTANT_HANDLES.HISTORY}>
      <div className="px-mds-12 pb-mds-12">
        <SearchInput
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          aria-label={t("assistant.search")}
          placeholder={t("assistant.search")}
          fieldSize="sm"
          wrapperClassName="max-w-none"
          className="max-w-none"
        />
      </div>
      <nav
        aria-label={t(archived ? "assistant.archivedThreads" : "assistant.history")}
        className="min-h-0 flex-1 overflow-y-auto px-mds-12 pb-mds-12"
      >
        {loading && (
          <div role="status" className="space-y-3 px-2">
            <span className="sr-only">{t("assistant.loading")}</span>
            {[1, 2, 3].map((id) => (
              <Skeleton key={id} className="h-14 w-full motion-reduce:animate-none" />
            ))}
          </div>
        )}
        {error && (
          <div role="alert" className="p-3 text-sm">
            <p>{t("assistant.loadError")}</p>
            {onRetry && (
              <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
                {t("assistant.retry")}
              </Button>
            )}
          </div>
        )}
        {!loading && !error && threads.length === 0 && (
          <p className="px-3 py-6 text-sm leading-6 text-neutral-500 dark:text-neutral-400">
            {t(search ? "assistant.noMatches" : "assistant.noThreads")}
          </p>
        )}
        {groupAssistantThreads(threads).map((group) => (
          <section key={group.period} className="mb-mds-12">
            <h3 className="px-mds-12 pb-mds-4 text-xs text-mds-text-muted">
              {t(`assistant.periods.${group.period}`)}
            </h3>
            <ul>
              {group.threads.map((thread) => (
                <li key={thread.id}>
                  <Link
                    to={`/assistant/${thread.id}`}
                    onClick={onNavigate}
                    data-testid={ASSISTANT_HANDLES.THREAD}
                    aria-current={selectedId === thread.id ? "page" : undefined}
                    className={cn(
                      "flex items-baseline gap-mds-8 rounded-mds-button px-mds-12 py-mds-8 text-sm text-mds-text-body transition-colors duration-mds-control hover:bg-mds-bg-subtle",
                      "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
                      {
                        "bg-primary-100 font-semibold text-primary-800 hover:bg-primary-100":
                          selectedId === thread.id,
                      },
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate" title={thread.title || undefined}>
                      {thread.title || t("assistant.untitled")}
                    </span>
                    <time
                      dateTime={thread.updatedAt}
                      className="shrink-0 text-xs font-normal text-mds-text-muted"
                    >
                      {formatLocalizedDate(
                        i18n.language,
                        thread.updatedAt,
                        group.period === ASSISTANT_THREAD_PERIODS.TODAY ? "HH:mm" : "d MMM",
                      )}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {hasMore && (
          <Button
            variant="ghost"
            className="mt-2 w-full text-xs"
            disabled={loadingMore}
            onClick={onLoadMore}
          >
            {t("assistant.loadMore")}
          </Button>
        )}
      </nav>
      <div className="border-t border-mds-border p-mds-8">
        <Button
          variant="ghost"
          className="w-full justify-start gap-mds-8 px-mds-12 font-sans text-sm font-normal normal-case tracking-normal text-mds-text-muted"
          onClick={() => onArchived(!archived)}
        >
          <ToggleIcon className="size-4" aria-hidden />
          {t(archived ? "assistant.showRecent" : "assistant.showArchived")}
        </Button>
      </div>
    </div>
  );
}
