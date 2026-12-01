import {
  Check,
  ChevronUp,
  ListChecks,
  LoaderCircle,
  MessageCircle,
  MousePointer2,
  Sparkles,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { CourseAuthoringDrawer } from "~/modules/CourseAuthoring/CourseAuthoringDrawer";

import type { ReactNode } from "react";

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
  const statusIcon = working ? (
    <LoaderCircle className="size-3 motion-safe:animate-spin" />
  ) : (
    <Check className="size-3" />
  );
  const takeControl = (
    <Button
      size="sm"
      type="button"
      variant="outline"
      className="h-8 shrink-0 rounded-full px-3"
      disabled={!canStop}
      onClick={onTakeControl}
    >
      <MousePointer2 className="size-3.5" />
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
        <div className="flex items-center gap-2 pl-1">
          <Sparkles aria-hidden="true" className="size-4 shrink-0 text-primary-600" />
          <span className="truncate text-sm font-semibold text-neutral-950">{title}</span>
          {working && takeControl}
        </div>
      }
      background={
        !open && (
          <div className="pointer-events-none fixed inset-x-0 bottom-14 z-30 flex justify-center px-3 sm:bottom-4 sm:justify-end sm:pr-5">
            <div
              data-testid="live-creator-dock"
              className="pointer-events-auto w-full max-w-[26rem] rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-lg motion-safe:animate-in motion-safe:slide-in-from-bottom-2"
            >
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  aria-label={t("liveCreator.workspace.openChat")}
                  aria-expanded={false}
                  aria-haspopup="dialog"
                  onClick={() => onOpenChange(true)}
                  className="flex min-w-0 items-center gap-2 rounded-full px-1.5 py-0.5 text-left hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-50 text-primary-700">
                    <MessageCircle className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-neutral-900">
                      {title}
                    </span>
                    <span
                      role="status"
                      className={cn(
                        "flex items-center gap-1 truncate text-[11px] text-neutral-500",
                        working && "text-primary-700",
                      )}
                    >
                      {statusIcon}
                      {status}
                    </span>
                  </span>
                  <ChevronUp aria-hidden="true" className="size-3.5 shrink-0 text-neutral-500" />
                </button>
                {working && takeControl}
                {!working && count > 0 && (
                  <Button
                    data-testid="live-creator-dock-review"
                    size="sm"
                    type="button"
                    variant="outline"
                    className="h-8 shrink-0 rounded-full px-3"
                    onClick={onReview}
                  >
                    <ListChecks className="size-3.5" />
                    {t("liveCreator.review")} ({count})
                  </Button>
                )}
              </div>
              {composer}
            </div>
          </div>
        )
      }
    >
      {children}
    </CourseAuthoringDrawer>
  );
}
