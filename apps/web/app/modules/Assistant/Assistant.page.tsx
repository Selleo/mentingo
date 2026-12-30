import { Link, useParams } from "@remix-run/react";
import { ChevronLeft, History, LoaderCircle, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useCurrentUserSuspense } from "~/api/queries";
import { useAssistantAvailability } from "~/api/queries/assistant/useAssistantAvailability";
import { useAssistantThread } from "~/api/queries/assistant/useAssistantThread";
import { useAssistantThreads } from "~/api/queries/assistant/useAssistantThreads";
import { PageHeader } from "~/components/PageHeader/PageHeader";
import { PageWrapper } from "~/components/PageWrapper";
import { Button } from "~/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "~/components/ui/sheet";
import { useDebounce } from "~/hooks/useDebounce";
import { useMediaQuery } from "~/hooks/useMediaQuery";

import { ASSISTANT_HANDLES } from "../../../e2e/data/assistant/handles";

import { AiViewSwitch } from "./components/AiViewSwitch";
import { AssistantConversation } from "./components/AssistantConversation";
import { AssistantThreadList } from "./components/AssistantThreadList";
import { assistantSessionKey, useAssistantSession } from "./useAssistantSession";
import { useRetryAssistant } from "./useRetryAssistant";

const HISTORY_PANEL_MEDIA_QUERY = { minWidth: 1024 };

export default function AssistantPage() {
  const { data: user } = useCurrentUserSuspense();
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const key = assistantSessionKey(user, origin);
  return <AssistantWorkspace key={key} sessionKey={key} />;
}

function AssistantWorkspace({ sessionKey }: { sessionKey: string }) {
  const { t } = useTranslation();
  const { threadId } = useParams();
  const isDesktop = useMediaQuery(HISTORY_PANEL_MEDIA_QUERY);
  // Until the person opens or hides the panel, it shows only when there is history to list.
  const [isPanelOpen, setIsPanelOpen] = useState<boolean | null>(null);
  const { data: thread } = useAssistantThread(threadId ?? "");
  const availability = useAssistantAvailability();
  const retryAssistant = useRetryAssistant();
  const session = useAssistantSession(sessionKey, threadId);
  const [hasConversationFailed, setHasConversationFailed] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const query = useDebounce(search);
  const threads = useAssistantThreads(query, archived);
  const hasHistory =
    archived ||
    Boolean(search) ||
    Boolean(threads.data?.pages.some((page) => page.items.length > 0));
  const isPanelVisible = isDesktop && (isPanelOpen ?? hasHistory);
  const hasChatError =
    hasConversationFailed ||
    session.resumeFailed ||
    availability.isError ||
    availability.data?.available === false;
  const listProps = {
    threads: threads.data?.pages.flatMap((page) => page.items) ?? [],
    selectedId: threadId,
    search,
    onSearch: setSearch,
    archived,
    onArchived: setArchived,
    onNavigate: () => setHistoryOpen(false),
    loading: threads.isPending,
    error: threads.isError,
    // The chat already offers a retry that reloads the history too.
    onRetry: hasChatError ? undefined : retryAssistant,
    hasMore: threads.hasNextPage,
    loadingMore: threads.isFetchingNextPage,
    onLoadMore: () => {
      void threads.fetchNextPage();
    },
  };

  const openHistory = () => {
    if (isDesktop) setIsPanelOpen(true);
    else setHistoryOpen(true);
  };

  return (
    <PageWrapper
      breadcrumbs={[
        { title: t("navigationSideBar.aiAssistant"), href: "/assistant" },
        ...(threadId && thread?.title
          ? [{ title: thread.title, href: `/assistant/${threadId}` }]
          : []),
      ]}
      className="flex min-h-0 flex-1 flex-col"
      wrapperClassName="h-[calc(100%-var(--top-bar-height))] min-h-0 overflow-hidden bg-mds-bg-page dark:bg-neutral-950"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-mds-16">
        <PageHeader
          title={t("navigationSideBar.aiAssistant")}
          description={t("pageDescriptions.assistant")}
          className="shrink-0"
          actions={
            <Button asChild className="gap-mds-8">
              <Link
                to="/assistant"
                onClick={session.startNew}
                data-testid={ASSISTANT_HANDLES.NEW_THREAD}
              >
                <Plus className="size-4" aria-hidden />
                {t("assistant.newConversation")}
              </Link>
            </Button>
          }
        />
        <div className="flex shrink-0 items-center gap-mds-8 empty:hidden">
          <AiViewSwitch active="chat" />
          {!isPanelVisible && (
            <Button
              variant="ghost"
              className="gap-mds-8"
              aria-label={t("assistant.openHistory")}
              onClick={openHistory}
            >
              <History className="size-4" aria-hidden />
              {t("assistant.historyTitle")}
            </Button>
          )}
        </div>
        <div className="flex min-h-0 flex-1 gap-mds-16">
          {isPanelVisible && (
            <aside className="flex w-72 shrink-0 flex-col overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface">
              <div className="flex items-center justify-between py-mds-12 pl-mds-24 pr-mds-12">
                <h2 className="truncate font-mds-display text-base font-semibold text-mds-text">
                  {t(archived ? "assistant.archived" : "assistant.historyTitle")}
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={t("assistant.hideHistory")}
                  onClick={() => setIsPanelOpen(false)}
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </Button>
              </div>
              <AssistantThreadList {...listProps} />
            </aside>
          )}
          <section
            data-testid={ASSISTANT_HANDLES.PAGE}
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface"
          >
            {session.isResuming && (
              <div
                role="status"
                className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground"
              >
                <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
                {t("assistant.loading")}
              </div>
            )}
            {session.resumeFailed && (
              <div role="alert" className="m-auto p-8 text-center text-sm text-muted-foreground">
                <p>{t("assistant.threadUnavailable")}</p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => {
                    session.retryResume();
                    retryAssistant();
                  }}
                >
                  {t("assistant.retry")}
                </Button>
              </div>
            )}
            {!session.isResuming && !session.resumeFailed && (
              <AssistantConversation
                key={threadId ?? `new-${session.newConversationRevision}`}
                threadId={threadId ?? ""}
                onFailedLoadChange={setHasConversationFailed}
              />
            )}
          </section>
        </div>
      </div>
      <Sheet open={historyOpen && !isDesktop} onOpenChange={setHistoryOpen}>
        <SheetContent
          side="left"
          className="flex w-[min(90vw,380px)] flex-col gap-0 border-border bg-background p-0 sm:max-w-[380px]"
          overlayClassName="bg-[rgba(0,0,0,0.28)]"
        >
          <div className="p-mds-16">
            <SheetTitle className="text-base">
              {t(archived ? "assistant.archivedThreads" : "assistant.history")}
            </SheetTitle>
            <SheetDescription className="sr-only">{t("assistant.recent")}</SheetDescription>
          </div>
          <AssistantThreadList {...listProps} />
        </SheetContent>
      </Sheet>
    </PageWrapper>
  );
}
