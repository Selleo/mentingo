import { Check, ChevronUp, ListChecks, LoaderCircle, MousePointer2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { CourseAuthoringDrawer } from "~/modules/CourseAuthoring/CourseAuthoringDrawer";

import type { CSSProperties, ReactNode } from "react";

type Props = {
  title: string;
  status: string;
  working: boolean;
  canStop: boolean;
  open: boolean;
  count: number;
  children: ReactNode;
  composer: ReactNode;
  onOpenChange: (open: boolean) => void;
  onReview: () => void;
  onTakeControl: () => void;
};

type DockInsets = { left: number; right: number };

/** Tracks the editor content area so the fixed dock centres on it instead of the whole viewport. */
function useContentInsets(enabled: boolean) {
  const anchor = useRef<HTMLDivElement>(null);
  const [insets, setInsets] = useState<DockInsets | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const content = anchor.current?.closest("main");
    if (!content) return;
    const update = () => {
      const rect = content.getBoundingClientRect();
      const left = Math.max(0, Math.round(rect.left));
      const right = Math.max(0, Math.round(window.innerWidth - rect.right));
      setInsets((current) =>
        current?.left === left && current.right === right ? current : { left, right },
      );
    };
    update();
    window.addEventListener("resize", update);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(content);
    return () => {
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [enabled]);
  return { anchor, insets };
}

export function CreatorDrawer({
  title,
  status,
  working,
  canStop,
  open,
  count,
  children,
  composer,
  onOpenChange,
  onReview,
  onTakeControl,
}: Props) {
  const { t } = useTranslation();
  const { anchor, insets } = useContentInsets(!open);
  const statusIcon = working ? (
    <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 motion-safe:animate-spin" />
  ) : (
    <Check aria-hidden="true" className="size-3.5 shrink-0" />
  );
  const dockPosition: CSSProperties | undefined = insets
    ? { left: insets.left, right: insets.right }
    : undefined;
  const takeControl = (compact: boolean) => (
    <Button
      size="sm"
      type="button"
      variant="outline"
      className={cn("shrink-0 rounded-full", compact ? "h-7 gap-1 px-2.5 text-xs" : "h-8 px-3")}
      disabled={!canStop}
      onClick={onTakeControl}
    >
      <MousePointer2 aria-hidden="true" className="size-3.5" />
      {t("liveCreator.workspace.takeControl")}
    </Button>
  );
  return (
    <CourseAuthoringDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={t("liveCreator.workspace.description")}
      animateClose
      headerAction={
        <div className="flex min-w-0 items-center gap-2 pl-1">
          <span className="truncate text-sm font-semibold text-neutral-950">{title}</span>
          {working && takeControl(false)}
        </div>
      }
      background={
        !open && (
          <div
            ref={anchor}
            style={dockPosition}
            className="pointer-events-none fixed inset-x-0 bottom-14 z-30 flex justify-center px-3 sm:bottom-4 sm:px-6"
          >
            <div
              data-testid="live-creator-dock"
              className="pointer-events-auto w-full min-w-0 max-w-[34rem] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-lg motion-safe:duration-200 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 dark:border-neutral-700 dark:bg-neutral-900"
            >
              <div className="flex min-h-8 items-center gap-1.5 px-2 pt-1">
                <button
                  type="button"
                  aria-label={t("liveCreator.workspace.openChat")}
                  aria-expanded={false}
                  aria-haspopup="dialog"
                  onClick={() => onOpenChange(true)}
                  className={cn(
                    "flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1.5 text-left text-xs text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 motion-reduce:transition-none dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-neutral-50",
                    working && "text-primary-700 dark:text-primary-300",
                  )}
                >
                  {statusIcon}
                  <span role="status" className="min-w-0 truncate">
                    {status}
                  </span>
                  <ChevronUp aria-hidden="true" className="ml-auto size-3.5 shrink-0 opacity-70" />
                </button>
                {working && takeControl(true)}
                {!working && count > 0 && (
                  <Button
                    data-testid="live-creator-dock-review"
                    size="sm"
                    type="button"
                    variant="outline"
                    className="h-7 shrink-0 gap-1 rounded-full px-2.5 text-xs"
                    onClick={onReview}
                  >
                    <ListChecks aria-hidden="true" className="size-3.5" />
                    {t("liveCreator.review")} ({count})
                  </Button>
                )}
              </div>
              <div className="px-1 pb-1 [&_form]:mt-0 [&_form]:bg-transparent [&_form]:px-1 [&_form]:py-0.5">
                {composer}
              </div>
            </div>
          </div>
        )
      }
    >
      {children}
    </CourseAuthoringDrawer>
  );
}
