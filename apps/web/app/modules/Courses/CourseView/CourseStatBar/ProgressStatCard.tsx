import { Activity } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { formatDuration } from "~/modules/Courses/utils/formatDuration";

type ProgressStatCardProps = {
  completedChapterCount: number;
  courseChapterCount: number;
  isDraftCourse: boolean;
  isAdminExperience: boolean;
  onEnterLearningMode: () => void;
  timeLeftSeconds: number;
};

export default function ProgressStatCard({
  completedChapterCount,
  courseChapterCount,
  isDraftCourse,
  isAdminExperience,
  onEnterLearningMode,
  timeLeftSeconds,
}: ProgressStatCardProps) {
  const { t } = useTranslation();
  const progressPercentage =
    courseChapterCount > 0 ? Math.round((completedChapterCount / courseChapterCount) * 100) : 0;
  const isCourseFinished =
    !isAdminExperience && courseChapterCount > 0 && completedChapterCount >= courseChapterCount;
  const remainingLabel = t("modernCourseView.stats.remainingApprox", {
    time: formatDuration(timeLeftSeconds, t),
  });

  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface p-5">
      <div
        className={cn("flex flex-col gap-y-mds-16 transition-all duration-200", {
          "group-hover:blur-[2px]": isAdminExperience,
        })}
      >
        <h3 className="flex items-center gap-x-mds-8 text-base font-bold text-mds-text">
          <Activity aria-hidden className="size-mds-icon-md text-mds-text-muted" />
          {t("modernCourseView.stats.yourProgress")}
        </h3>
        <div className="flex items-center gap-x-mds-16">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercentage}
            aria-label={t("modernCourseView.stats.chapterProgress", {
              completed: completedChapterCount,
              count: courseChapterCount,
              total: courseChapterCount,
            })}
            className="h-2 flex-1 overflow-hidden rounded-mds-pill bg-mds-bg-subtle"
          >
            <div
              className="h-full rounded-mds-pill bg-primary-700 transition-all duration-mds-element"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
          <span className="text-sm font-bold text-mds-text">{progressPercentage}%</span>
        </div>
        {isCourseFinished && (
          <p className="text-sm text-mds-text-muted">
            {t("modernCourseView.stats.courseFinished")}
          </p>
        )}
        {!isCourseFinished && timeLeftSeconds > 0 && (
          <p className="text-sm text-mds-text-muted">{remainingLabel}</p>
        )}
      </div>
      {isAdminExperience && (
        <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-neutral-950/35 opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100">
          <p className="mx-3 rounded-xl  bg-white/95 px-4 py-3 text-center text-sm font-semibold text-neutral-950 ">
            {isDraftCourse ? (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span>
                      <Button
                        type="button"
                        disabled
                        variant="link"
                        className="h-auto p-0 text-primary-700 underline"
                      >
                        {t("modernCourseView.learningMode.enter")}
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent variant="black">
                    {t("modernCourseView.draftCourseTooltip")}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : (
              <Button
                type="button"
                onClick={onEnterLearningMode}
                variant="link"
                className="h-auto p-0 text-primary-700 underline transition-colors hover:text-primary-800"
              >
                {t("modernCourseView.learningMode.enter")}
              </Button>
            )}
            {t("modernCourseView.stats.trackProgress")}
          </p>
        </div>
      )}
    </div>
  );
}
