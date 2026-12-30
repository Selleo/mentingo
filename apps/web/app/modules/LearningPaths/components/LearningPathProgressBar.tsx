import { COURSE_PROGRESS_STATUSES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { Progress } from "~/components/ui/progress";

import { LEARNING_PATH_CARD_HANDLES } from "../../../../e2e/data/learning-paths/handles";

import type { LearningPathCoursePreview } from "./learningPaths.types";

type LearningPathProgressBarProps = {
  courses: LearningPathCoursePreview[];
};

export function LearningPathProgressBar({ courses }: LearningPathProgressBarProps) {
  const { t } = useTranslation();

  const completedCourseCount = courses.filter(
    (course) => course.progress === COURSE_PROGRESS_STATUSES.COMPLETED,
  ).length;
  const progressPercent = Math.round((completedCourseCount / courses.length) * 100);

  return (
    <div className="flex w-full flex-col gap-mds-8">
      <div className="flex items-baseline justify-between gap-mds-12 font-mds-display text-xs font-semibold uppercase tracking-[var(--mds-text-label-tracking)] text-mds-text-secondary">
        <span>{t("learningPathsView.progress.title")}</span>
        <span className="tabular-nums">{progressPercent}%</span>
      </div>
      <Progress
        value={progressPercent}
        aria-label={t("learningPathsView.progress.title")}
        data-testid={LEARNING_PATH_CARD_HANDLES.PROGRESS_BAR}
        className="h-1.5 bg-mds-bg-subtle"
        indicatorClassName="bg-primary-700"
      />
      <span className="text-xs text-mds-text-muted">
        {t("learningPathsView.progress.summary", {
          completed: completedCourseCount,
          total: courses.length,
        })}
      </span>
    </div>
  );
}
