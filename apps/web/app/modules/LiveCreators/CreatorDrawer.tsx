import { ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";
import { CourseAuthoringDrawer } from "~/modules/CourseAuthoring/CourseAuthoringDrawer";

import { CreatorSessionAction } from "./CreatorSessionAction";

import type { ReactNode } from "react";

type Props = {
  title: string;
  history: ReactNode;
  status?: string;
  working: boolean;
  open: boolean;
  count: number;
  children: ReactNode;
  composer: ReactNode;
  onOpenChange: (open: boolean) => void;
  onReview: () => void;
};

export function CreatorDrawer({
  title,
  history,
  status,
  working,
  open,
  count,
  children,
  composer,
  onOpenChange,
  onReview,
}: Props) {
  const { t } = useTranslation();
  return (
    <CourseAuthoringDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={t("liveCreator.workspace.description")}
      animateClose
      headerAction={<div className="flex min-w-0 items-center gap-1">{history}</div>}
      background={
        !open && (
          <div className="pointer-events-none fixed inset-x-0 bottom-14 z-30 flex justify-center px-3 sm:bottom-4 sm:px-6">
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
                  {status ? (
                    <span role="status" className="min-w-0 truncate">
                      {status}
                    </span>
                  ) : (
                    <span className="min-w-0 truncate">{title}</span>
                  )}
                  <ChevronUp aria-hidden="true" className="ml-auto size-3.5 shrink-0 opacity-70" />
                </button>
                {!working && (
                  <CreatorSessionAction
                    count={count}
                    onReview={onReview}
                    reviewTestId="live-creator-dock-review"
                  />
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
