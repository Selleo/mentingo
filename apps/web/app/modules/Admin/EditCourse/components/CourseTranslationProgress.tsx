import { CircleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Progress } from "~/components/ui/progress";
import { cn } from "~/lib/utils";

type CourseTranslationProgressProps = {
  status?: "queued" | "running" | "completed" | "failed";
  completedFields?: number;
  totalFields?: number;
  isStarting?: boolean;
  className?: string;
};

type Phase = "preparing" | "translating" | "saving" | "failed";

const TRACK_CLASS = "h-1 rounded-full bg-neutral-100";

export function CourseTranslationProgress({
  status,
  completedFields = 0,
  totalFields = 0,
  isStarting = false,
  className,
}: CourseTranslationProgressProps) {
  const { t } = useTranslation();
  if (!isStarting && (!status || status === "completed")) return null;

  const hasTotal = !isStarting && totalFields > 0;
  const completed = Math.max(0, Math.min(completedFields, totalFields));

  let phase: Phase = "preparing";
  if (!isStarting && status === "failed") phase = "failed";
  else if (hasTotal && status === "running") {
    phase = completedFields >= totalFields ? "saving" : "translating";
  }

  const label = {
    preparing: t("adminCourseView.common.translationJobPreparing"),
    translating: t("adminCourseView.common.translationJobRunning"),
    saving: t("adminCourseView.common.translationJobSaving"),
    failed: t("adminCourseView.common.translationJobFailed"),
  }[phase];

  const countText = hasTotal
    ? t("adminCourseView.common.translationJobProgress", {
        completedFields: completed,
        totalFields,
      })
    : null;
  const percent = hasTotal ? (completed / totalFields) * 100 : 0;
  const isFailed = phase === "failed";

  return (
    <div
      data-phase={phase}
      className={cn("flex min-h-9 flex-col justify-center gap-y-1.5", className)}
    >
      <div className="flex items-baseline justify-between gap-x-4 text-sm">
        <p
          role="status"
          className={cn(
            "flex min-w-0 items-center gap-1.5",
            isFailed ? "text-destructive" : "font-medium text-neutral-900",
          )}
        >
          {isFailed && <CircleAlert aria-hidden="true" className="size-4 shrink-0 self-center" />}
          <span className="break-words">{label}</span>
        </p>
        {countText && (
          <span
            aria-hidden={phase === "translating" || undefined}
            className="shrink-0 tabular-nums text-neutral-600"
          >
            {countText}
          </span>
        )}
      </div>

      {phase === "translating" ? (
        <Progress
          aria-label={label}
          getValueLabel={() => countText ?? ""}
          value={percent}
          className={TRACK_CLASS}
          indicatorClassName="rounded-full duration-500 ease-out motion-reduce:transition-none"
        />
      ) : (
        !isFailed && (
          // Visual-only track: empty while the job is being accepted, full while results are
          // written. Announced through the status text, so it is hidden from assistive tech.
          <div aria-hidden="true" className={cn("relative overflow-hidden", TRACK_CLASS)}>
            <div
              className={cn(
                "absolute inset-y-0 left-0 rounded-full bg-primary",
                phase === "saving"
                  ? "w-full motion-safe:animate-pulse"
                  : "w-full bg-primary/20 motion-safe:animate-pulse",
              )}
            />
          </div>
        )
      )}
    </div>
  );
}
