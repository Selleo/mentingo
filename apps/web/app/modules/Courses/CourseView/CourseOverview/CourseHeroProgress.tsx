import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

import { COURSE_OVERVIEW_HANDLES } from "../../../../../e2e/data/courses/handles";
import { getProgressPercentage } from "../courseLessonProgress";

const RING_RADIUS = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

type CourseHeroProgressProps = {
  completedLessonCount: number;
  lessonCount: number;
  className?: string;
};

/** Learner's lesson progress shown over the course cover in the hero. */
export default function CourseHeroProgress({
  completedLessonCount,
  lessonCount,
  className,
}: CourseHeroProgressProps) {
  const { t } = useTranslation();
  const progressPercentage = getProgressPercentage(completedLessonCount, lessonCount);
  const progressLabel = t("modernCourseView.overview.lessonsProgress", {
    completed: completedLessonCount,
    count: lessonCount,
    total: lessonCount,
  });

  return (
    <div
      data-testid={COURSE_OVERVIEW_HANDLES.HERO_PROGRESS}
      className={cn(
        "flex w-fit items-center gap-x-mds-12 rounded-mds-card bg-mds-bg-surface py-mds-12 pl-mds-12 pr-mds-16 text-mds-text shadow-md",
        className,
      )}
    >
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercentage}
        aria-label={progressLabel}
        className="relative grid size-14 shrink-0 place-items-center"
      >
        <svg aria-hidden viewBox="0 0 64 64" className="absolute inset-0 size-full -rotate-90">
          <circle
            cx="32"
            cy="32"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="5"
            className="stroke-primary-100"
          />
          <circle
            cx="32"
            cy="32"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE * (1 - progressPercentage / 100)}
            className="stroke-primary-500 transition-[stroke-dashoffset] duration-mds-element"
          />
        </svg>
        <span className="relative font-mds-display text-base font-semibold leading-none">
          {progressPercentage}%
        </span>
      </div>
      <div className="flex min-w-0 flex-col">
        <span className="text-xs text-mds-text-muted">
          {t("modernCourseView.stats.yourProgress")}
        </span>
        <span className="font-mds-display text-base font-bold">{progressLabel}</span>
      </div>
    </div>
  );
}
