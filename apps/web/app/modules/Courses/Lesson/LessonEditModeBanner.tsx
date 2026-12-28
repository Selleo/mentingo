import { COURSE_STATUSES, PERMISSIONS } from "@repo/shared";
import { GraduationCap, SquarePen } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useToggleCourseStudentMode } from "~/api/mutations";
import { useCurrentUser } from "~/api/queries";
import { hasPermission } from "~/common/permissions/permission.utils";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";

export const LESSON_EDIT_MODE_BANNER_TEST_ID = "lesson-edit-mode-banner";

/** Bar above a lesson telling a course editor they are not in learning mode, with a way into it. */
export function LessonEditModeBanner() {
  const { t } = useTranslation();
  const { course, isAdminExperience } = useCourseAccessProvider();
  const { data: currentUser } = useCurrentUser();
  const { mutate: toggleLearningMode, isPending: isTogglingLearningMode } =
    useToggleCourseStudentMode(course.id);

  const canUseLearningMode = hasPermission(
    currentUser?.permissions ?? [],
    PERMISSIONS.LEARNING_MODE_USE,
  );

  if (!isAdminExperience || !canUseLearningMode) return null;

  // Draft courses cannot be studied yet, same rule as on the course page.
  const isDraftCourse = course.status === COURSE_STATUSES.DRAFT;

  const learningModeButton = (
    <Button
      variant="default"
      disabled={isTogglingLearningMode || isDraftCourse}
      onClick={() => toggleLearningMode({ enabled: true })}
      className="flex shrink-0 items-center gap-mds-8"
    >
      <GraduationCap aria-hidden="true" className="size-4 shrink-0" />
      {t("modernCourseView.learningMode.enter")}
    </Button>
  );

  return (
    <div
      data-testid={LESSON_EDIT_MODE_BANNER_TEST_ID}
      className="flex flex-col items-start justify-between gap-mds-12 rounded-mds-card border border-dashed border-primary-300 bg-primary-100 px-mds-24 py-mds-16 md:flex-row md:items-center"
    >
      <div className="flex min-w-0 items-start gap-mds-12 md:items-center">
        <SquarePen aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-600 md:mt-0" />
        <p className="min-w-0 text-mds-body text-mds-text">
          <span className="font-mds-display font-semibold">
            {t("studentLessonView.editMode.title")}
          </span>{" "}
          <span className="text-mds-text-secondary">· {t("studentLessonView.editMode.hint")}</span>
        </p>
      </div>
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
    </div>
  );
}
