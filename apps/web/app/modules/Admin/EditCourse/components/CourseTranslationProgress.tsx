import { CircleAlert, LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Progress } from "~/components/ui/progress";

type CourseTranslationProgressProps = {
  status?: "queued" | "running" | "completed" | "failed";
  completedFields?: number;
  totalFields?: number;
  isStarting?: boolean;
};

export function CourseTranslationProgress({
  status,
  completedFields = 0,
  totalFields = 0,
  isStarting = false,
}: CourseTranslationProgressProps) {
  const { t } = useTranslation();
  if (!isStarting && (!status || status === "completed")) return null;

  if (!isStarting && status === "failed") {
    return (
      <div
        role="status"
        className="flex items-start gap-2 rounded-lg border border-destructive/25 bg-background px-4 py-3 text-sm text-destructive"
      >
        <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
        <p>{t("adminCourseView.common.translationJobFailed")}</p>
      </div>
    );
  }

  const hasTotal = !isStarting && totalFields > 0;
  const isSaving = hasTotal && status === "running" && completedFields >= totalFields;
  const showProgress = hasTotal && !isSaving;
  const progressLabel = t("adminCourseView.common.translationJobRunning");
  const progressText = t("adminCourseView.common.translationJobProgress", {
    completedFields,
    totalFields,
  });
  let statusText = t("adminCourseView.common.translationJobPreparing");
  if (isSaving) statusText = t("adminCourseView.common.translationJobSaving");
  if (showProgress) statusText = progressLabel;

  return (
    <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-foreground">
      <div role="status" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <LoaderCircle
            aria-hidden="true"
            className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none"
          />
          {statusText}
        </p>
        {showProgress && (
          <span className="text-sm tabular-nums text-muted-foreground">{progressText}</span>
        )}
      </div>
      {showProgress && (
        <Progress
          aria-label={progressLabel}
          getValueLabel={() => progressText}
          value={Math.min(100, (completedFields / totalFields) * 100)}
          className="h-1.5"
          indicatorClassName="motion-reduce:transition-none"
        />
      )}
    </div>
  );
}
