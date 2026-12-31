import { LocateFixed, PanelRightClose, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { AiChatGuidance } from "~/components/AiChatGuidance";
import { useNavigationStore } from "~/components/Navigation/stores/navigationStore";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { useRegisterCreatorDrawer } from "~/modules/CourseAuthoring/authoringSessionVisibility";
import { CourseGenerationFileDropContext } from "~/modules/CourseAuthoring/components/CourseGenerationFileDropContext";

import { CreatorApply } from "./CreatorApply";
import { CreatorReviewActions } from "./CreatorReviewActions";
import { useCreatorView } from "./creatorViewContext";

import type { LiveCreatorSnapshot } from "./liveCreator.types";
import type { DragEvent, ReactNode } from "react";

type CreatorPanelProps = {
  snapshot: LiveCreatorSnapshot;
  editing: boolean;
  title: string;
  /** What AI does right now. The conversation shows it, so only the hidden panel repeats it. */
  status?: string;
  /** Something the author has to know before going on. */
  problem?: string;
  /** The conversation ends with a question, which is out of sight while the panel is hidden. */
  needsReply: boolean;
  threads: ReactNode;
  conversation: ReactNode;
  composer: ReactNode;
  onClose: () => void;
};

const holdsFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes("Files");

/** How close to the end the author has to be for new messages to scroll into view. */
const END_DISTANCE = 80;

/**
 * AI beside the page, as a part of the app frame. The page keeps its own layout and shows the
 * changes; the panel holds the whole conversation. On small screens it covers the page and can be
 * put away to look at the result.
 */
export function CreatorPanel({
  snapshot,
  editing,
  title,
  status,
  problem,
  needsReply,
  threads,
  conversation,
  composer,
  onClose,
}: CreatorPanelProps) {
  const { t } = useTranslation();
  const { changes, panelOpen, setPanelOpen, following, setFollowing } = useCreatorView();
  const setMenuYields = useNavigationStore((state) => state.setMenuYields);
  const working = snapshot.status === "generating";
  let closedLabel = title;
  if (changes.length) closedLabel = t("liveCreator.bar.count", { count: changes.length });
  if (needsReply) closedLabel = t("liveCreator.replyNeeded");
  const isReviewing = !working && changes.length > 0;
  // The assistant's own button gives way, so the page never offers two places to write.
  useRegisterCreatorDrawer(true);
  useEffect(() => {
    setMenuYields(true);
    return () => setMenuYields(false);
  }, [setMenuYields]);

  const dropHandler = useRef<((files: File[]) => void) | null>(null);
  const registerDropHandler = useCallback((handler: ((files: File[]) => void) | null) => {
    dropHandler.current = handler;
  }, []);

  const history = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  useEffect(() => {
    if (!content.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (atEnd.current && history.current)
        history.current.scrollTop = history.current.scrollHeight;
    });
    observer.observe(content.current);
    return () => observer.disconnect();
  }, []);

  return (
    <CourseGenerationFileDropContext.Provider value={registerDropHandler}>
      <aside
        data-creator-panel
        data-testid="live-creator-panel"
        aria-label={title}
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-mds-border bg-mds-bg-surface sm:w-[26rem] motion-safe:duration-200 motion-safe:animate-in motion-safe:slide-in-from-right-8",
          "max-xl:shadow-xl",
          { "max-xl:hidden": !panelOpen },
        )}
        onDragOver={(event) => {
          if (holdsFiles(event)) event.preventDefault();
        }}
        onDrop={(event) => {
          if (!holdsFiles(event)) return;
          event.preventDefault();
          dropHandler.current?.(Array.from(event.dataTransfer.files));
        }}
      >
        <header className="flex h-[var(--top-bar-height)] shrink-0 items-center gap-mds-4 border-b border-mds-border px-mds-8">
          <div className="min-w-0 flex-1">{threads}</div>
          <AiChatGuidance productAnalytics />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0 text-mds-text-body xl:hidden"
            aria-label={t("liveCreator.bar.hideConversation")}
            title={t("liveCreator.bar.hideConversation")}
            onClick={() => setPanelOpen(false)}
          >
            <PanelRightClose aria-hidden className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0 text-mds-text-body"
            aria-label={t("liveCreator.bar.close")}
            title={t("liveCreator.bar.close")}
            onClick={onClose}
          >
            <X aria-hidden className="size-4" />
          </Button>
        </header>
        <div
          ref={history}
          data-testid="live-creator-conversation"
          role="region"
          aria-label={title}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Lets keyboard users scroll the conversation.
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-mds-16 pb-mds-16 [scrollbar-width:thin]"
          onScroll={({ currentTarget }) => {
            const { scrollHeight, scrollTop, clientHeight } = currentTarget;
            atEnd.current = scrollHeight - scrollTop - clientHeight < END_DISTANCE;
          }}
        >
          <div ref={content}>{conversation}</div>
        </div>
        <footer className="shrink-0 border-t border-mds-border px-mds-12 pb-mds-12 pt-mds-8">
          {problem && (
            <p role="alert" className="pb-mds-8 text-sm text-error-800">
              {problem}
            </p>
          )}
          {isReviewing && (
            <div className="flex min-h-8 items-center gap-mds-4 pb-mds-8">
              <div className="min-w-0 flex-1">
                <CreatorReviewActions />
              </div>
              <CreatorApply snapshot={snapshot} editing={editing} />
            </div>
          )}
          {working && !following && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mb-mds-8 h-8 gap-mds-4 text-primary-700"
              onClick={() => setFollowing(true)}
            >
              <LocateFixed aria-hidden className="size-4" />
              {t("liveCreator.progress.follow")}
            </Button>
          )}
          {composer}
        </footer>
      </aside>
      {!panelOpen && (
        <Button
          type="button"
          data-creator-panel-button
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-mds-16 z-30 max-w-[calc(100vw-2rem)] gap-mds-8 shadow-lg md:bottom-mds-16 xl:hidden"
          aria-label={t("liveCreator.workspace.openChat")}
          onClick={() => setPanelOpen(true)}
        >
          <Sparkles
            aria-hidden
            className={cn("size-4 shrink-0", { "motion-safe:animate-pulse": working })}
          />
          <span className="truncate">{problem ?? status ?? closedLabel}</span>
        </Button>
      )}
    </CourseGenerationFileDropContext.Provider>
  );
}
