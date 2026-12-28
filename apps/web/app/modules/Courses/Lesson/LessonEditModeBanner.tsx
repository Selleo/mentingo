import { COURSE_STATUSES, PERMISSIONS } from "@repo/shared";
import { Eye, GraduationCap, SquarePen } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useToggleCourseStudentMode } from "~/api/mutations";
import { useCurrentUser } from "~/api/queries";
import { hasPermission } from "~/common/permissions/permission.utils";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { useOptionalLessonEditor } from "./LessonEditorContext";
import { lessonPrototypeEnabled } from "./lessonPrototype";

export const LESSON_EDIT_MODE_BANNER_TEST_ID = "lesson-edit-mode-banner";

/** Bar above a lesson telling a course editor they are not in learning mode, with a way into it. */
export function LessonEditModeBanner() {
  const { t } = useTranslation();
  const actions = useOptionalLessonEditor()?.actions;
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
  const editing = Boolean(actions) || lessonPrototypeEnabled;
  const ModeIcon = editing ? SquarePen : Eye;

  const learningModeButton = (
    <Button
      data-testid={LEARNING_HANDLES.ENTER_LEARNING_MODE}
      variant="default"
      disabled={isTogglingLearningMode || isDraftCourse}
      onClick={async () => {
        if (actions && !(await actions.flush())) return;
        toggleLearningMode({ enabled: true });
      }}
      className="flex h-auto min-h-mds-40 max-w-full items-center gap-mds-8 whitespace-normal py-mds-8"
    >
      <GraduationCap aria-hidden="true" className="size-4 shrink-0" />
      {t("modernCourseView.learningMode.enter")}
    </Button>
  );

  return (
    <div
      data-testid={LESSON_EDIT_MODE_BANNER_TEST_ID}
      className="flex flex-wrap items-center justify-between gap-mds-12 rounded-mds-card border border-dashed border-primary-300 bg-primary-100 px-mds-16 py-mds-12 sm:px-mds-24"
    >
      <div className="flex min-w-0 items-center gap-mds-12">
        <ModeIcon aria-hidden="true" className="size-5 shrink-0 text-primary-600" />
        <p className="flex min-w-0 flex-col text-mds-body leading-tight text-mds-text">
          <span className="font-mds-display font-semibold">
            {editing
              ? t("studentLessonView.editMode.title")
              : t("studentLessonView.inline.authorView")}
          </span>
          {actions && (
            <span className="text-mds-body-sm text-mds-text-secondary">
              {t("studentLessonView.inline.autosave")}
            </span>
          )}
        </p>
      </div>
      {isDraftCourse ? (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="max-w-full">{learningModeButton}</span>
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
