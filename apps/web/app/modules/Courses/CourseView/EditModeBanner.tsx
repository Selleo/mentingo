import { COURSE_STATUSES } from "@repo/shared";
import { GraduationCap, SquarePen } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useToggleCourseStudentMode } from "~/api/mutations/useToggleCourseStudentMode";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";

import { useCourseAccessProvider } from "../context/CourseAccessProvider";

import { EditContentAction } from "./EditContentAction";

import type { SupportedLanguages } from "@repo/shared";

type EditModeBannerProps = {
  language: SupportedLanguages;
};

/** Bar above the course hero telling an editor that course elements can be edited in place. */
export function EditModeBanner({ language }: EditModeBannerProps) {
  const { t } = useTranslation();
  const { course, isAdminExperience } = useCourseAccessProvider();
  const { mutate: toggleLearningMode, isPending: isTogglingLearningMode } =
    useToggleCourseStudentMode(course.id);

  if (!isAdminExperience) {
    return null;
  }

  // Draft courses cannot be studied yet, same rule as the hero's learning mode button.
  const isDraftCourse = course.status === COURSE_STATUSES.DRAFT;

  const learningModeButton = (
    <Button
      variant="outline"
      size="sm"
      disabled={isTogglingLearningMode || isDraftCourse}
      onClick={() => toggleLearningMode({ enabled: true })}
      className="flex items-center gap-2"
    >
      <GraduationCap aria-hidden className="size-4" />
      {t("modernCourseView.learningMode.enter")}
    </Button>
  );

  return (
    <div className="flex flex-col items-start justify-between gap-mds-12 rounded-mds-card border border-dashed border-primary-300 bg-primary-100 px-mds-24 py-mds-16 md:flex-row md:items-center">
      <div className="flex min-w-0 items-start gap-mds-12">
        <SquarePen aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-600" />
        <div className="min-w-0">
          <p className="font-mds-display text-base font-semibold text-mds-text">
            {t("modernCourseView.editMode.title")}
          </p>
          <p className="text-sm text-mds-text-muted">{t("modernCourseView.editMode.hint")}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {isDraftCourse ? (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>{learningModeButton}</span>
              </TooltipTrigger>
              <TooltipContent variant="black">
                {t("modernCourseView.draftCourseTooltip")}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : (
          learningModeButton
        )}
        <EditContentAction language={language} />
      </div>
    </div>
  );
}
