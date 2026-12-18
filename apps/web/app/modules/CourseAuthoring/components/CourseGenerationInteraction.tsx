/**
 * Text-first generation surface shared by the course page and future inline entry points.
 * The host supplies durable results and command controls; this view owns no routing,
 * API calls or authoring state and can fit a narrow editor panel.
 */
import { ArrowDown, BookOpen, FileUp, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

import { CourseGenerationFileDropContext } from "./CourseGenerationFileDropContext";

import type { ReactNode } from "react";

type Props = {
  hasExistingContent: boolean;
  welcome?: ReactNode;
  fileHint?: string;
  hasWork: boolean;
  activity: "working" | "waiting" | "failed" | "saved" | null;
  history?: ReactNode;
  review: ReactNode;
  activityAndQuestions: ReactNode;
  composer: ReactNode;
};

function revealLatest(viewport: HTMLDivElement) {
  const gallery = viewport.querySelector<HTMLElement>('[data-image-gallery="true"]');
  if (!gallery) {
    viewport.scrollTop = viewport.scrollHeight;
    return;
  }
  const top = gallery.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
  viewport.scrollTop += top;
}

/** Places the request, actionable results and composer in one reading order without dashboard rails. */
export const CourseGenerationInteraction = ({
  hasExistingContent,
  welcome,
  fileHint,
  hasWork,
  activity,
  history,
  review,
  activityAndQuestions,
  composer,
}: Props) => {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showJump, setShowJump] = useState(false);
  const followLatest = useRef(true);
  const dropHandler = useRef<((files: File[]) => void) | null>(null);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const dragDepth = useRef(0);
  const resetDrag = useCallback(() => {
    dragDepth.current = 0;
    setDraggingFiles(false);
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") resetDrag();
    };
    window.addEventListener("drop", resetDrag);
    window.addEventListener("dragend", resetDrag);
    window.addEventListener("blur", resetDrag);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("drop", resetDrag);
      window.removeEventListener("dragend", resetDrag);
      window.removeEventListener("blur", resetDrag);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [resetDrag]);
  const registerDropHandler = useCallback(
    (handler: ((files: File[]) => void) | null) => {
      dropHandler.current = handler;
      if (!handler) resetDrag();
    },
    [resetDrag],
  );
  useEffect(() => {
    const viewport = scrollRef.current;
    if (viewport && followLatest.current) revealLatest(viewport);
  }, [review, activityAndQuestions, history, activity]);
  useEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport) return;

    const keepLatestVisible = () => {
      if (followLatest.current) revealLatest(viewport);
    };
    const resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(keepLatestVisible);
    const mutationObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) resizeObserver?.observe(node);
        });
      });
      keepLatestVisible();
    });

    resizeObserver?.observe(viewport);
    Array.from(viewport.children).forEach((child) => resizeObserver?.observe(child));
    mutationObserver.observe(viewport, { childList: true, characterData: true, subtree: true });

    return () => {
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
  }, []);
  return (
    <CourseGenerationFileDropContext.Provider value={registerDropHandler}>
      <main
        className="flex min-h-0 w-full flex-1 flex-col"
        onDragEnter={(event) => {
          if (!Array.from(event.dataTransfer.types).includes("Files")) return;
          event.preventDefault();
          dragDepth.current += 1;
          if (dropHandler.current) setDraggingFiles(true);
        }}
        onDragLeave={(event) => {
          if (!Array.from(event.dataTransfer.types).includes("Files")) return;
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          const nextTarget = event.relatedTarget;
          if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
          if (nextTarget || dragDepth.current === 0) resetDrag();
        }}
        onDragOver={(event) => {
          if (!Array.from(event.dataTransfer.types).includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = dropHandler.current ? "copy" : "none";
        }}
        onDrop={(event) => {
          if (!Array.from(event.dataTransfer.types).includes("Files")) return;
          event.preventDefault();
          setDraggingFiles(false);
          dropHandler.current?.(Array.from(event.dataTransfer.files));
        }}
      >
        <div className="relative flex min-h-0 flex-1">
          <div
            ref={scrollRef}
            role={welcome ? undefined : "region"}
            aria-label={welcome ? undefined : t("courseAuthoring.title")}
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard scrolling and focus after jumping to the latest message.
            tabIndex={welcome ? undefined : 0}
            className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain pb-4 [container-type:inline-size] [scrollbar-width:thin]"
            onScroll={(event) => {
              const viewport = event.currentTarget;
              followLatest.current =
                viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 80;
              if (welcome) return;
              const gallery = viewport.querySelector('[data-image-gallery="true"]');
              const atGallery =
                gallery &&
                Math.abs(
                  gallery.getBoundingClientRect().top - viewport.getBoundingClientRect().top,
                ) < 8;
              setShowJump(!followLatest.current && !atGallery);
            }}
          >
            <div
              className={cn(
                "mx-auto w-full space-y-4",
                welcome ? "max-w-3xl" : "max-w-5xl",
                !hasWork && !welcome && "flex min-h-full flex-col justify-center",
              )}
            >
              {!hasWork &&
                (welcome ?? (
                  <div className="mx-auto max-w-xl py-4 text-center">
                    <BookOpen className="mx-auto mb-4 size-8 text-primary-700" aria-hidden />
                    <h2 className="h3 text-mds-text">
                      {t(
                        hasExistingContent
                          ? "courseAuthoring.conversation.emptyEdit"
                          : "courseAuthoring.conversation.emptyCreate",
                      )}
                    </h2>
                    <p className="mt-3 text-base leading-6 text-mds-text-muted">
                      {t(
                        hasExistingContent
                          ? "courseAuthoring.conversation.editHint"
                          : "courseAuthoring.conversation.createHint",
                      )}
                    </p>
                  </div>
                ))}
              {history}
              {activity && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2 text-sm text-neutral-600"
                >
                  {activity === "working" && (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  )}
                  <span>{t(`courseAuthoring.conversation.${activity}`)}</span>
                </div>
              )}
              {hasWork && review}
              {hasWork && activityAndQuestions}
            </div>
          </div>
          {hasWork && showJump && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 gap-2 rounded-full bg-white shadow-md"
              onClick={() => {
                if (!scrollRef.current) return;
                followLatest.current = true;
                scrollRef.current.focus({ preventScroll: true });
                revealLatest(scrollRef.current);
                setShowJump(false);
              }}
            >
              <ArrowDown className="size-4" aria-hidden />
              {t("courseAuthoring.conversation.jumpToLatest")}
            </Button>
          )}
          {draggingFiles && (
            <div
              data-testid="course-authoring-file-drop-overlay"
              role="status"
              className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-primary-500 bg-primary-50 p-6 text-center text-primary-800"
            >
              <FileUp className="size-10" aria-hidden="true" />
              <span className="text-lg font-semibold">
                {t("courseAuthoring.tools.attachFiles")}
              </span>
              <span className="text-sm">{fileHint ?? t("courseAuthoring.sources.fileHint")}</span>
            </div>
          )}
        </div>
        <div
          className={cn(
            "mx-auto max-h-full w-full shrink-0 overflow-y-auto overscroll-contain bg-white p-1 pt-2",
            welcome ? "max-w-3xl" : "max-w-5xl",
          )}
        >
          {composer}
        </div>
      </main>
    </CourseGenerationFileDropContext.Provider>
  );
};
