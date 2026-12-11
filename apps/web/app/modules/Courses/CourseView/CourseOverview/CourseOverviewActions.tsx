import { Link, useLocation, useParams } from "@remix-run/react";
import { PERMISSIONS, COURSE_STATUSES } from "@repo/shared";
import { GraduationCap, Play } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useEnrollCourse } from "~/api/mutations";
import {
  availableCoursesQueryOptions,
  courseQueryOptions,
  studentCoursesQueryOptions,
  useCurrentUser,
} from "~/api/queries";
import { topCoursesQueryOptions } from "~/api/queries/useTopCourses";
import { queryClient } from "~/api/queryClient";
import { hasPermission } from "~/common/permissions/permission.utils";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { useIsRegistrationEnabled } from "~/hooks/useIsRegistrationEnabled";
import { cn } from "~/lib/utils";
import { isCourseAttemptCompleted } from "~/modules/Courses/utils/courseCompletion";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { COURSE_OVERVIEW_HANDLES } from "../../../../../e2e/data/courses/handles";
import { CourseRepetition } from "../../components/CourseRepetition";
import { useCourseAccessProvider } from "../../context/CourseAccessProvider";

// Large buttons are 32px padded; on phones the hero card is narrower than "Enter learning mode" at
// that size, so they use 16px there, never grow past the card and cut a long label. The hero sits on
// the brand colour, so its main action takes a darker shade of the same palette to stand out.
const ACTION_BUTTON_CLASS_NAME =
  "max-w-full bg-primary-950 px-mds-16 text-white sm:px-[var(--mds-space-32)]";
const ACTION_LABEL_CLASS_NAME = "min-w-0 truncate";

type CourseOverviewActionsProps = {
  isTogglingLearningMode: boolean;
  onContinueLearning: () => void;
  onEnrollmentCompleted: () => void;
  onToggleLearningMode: () => void;
};

export default function CourseOverviewActions({
  isTogglingLearningMode,
  onContinueLearning,
  onEnrollmentCompleted,
  onToggleLearningMode,
}: CourseOverviewActionsProps) {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  const location = useLocation();
  const { language } = useLanguageStore();
  const { data: currentUser } = useCurrentUser();
  const isRegistrationEnabled = useIsRegistrationEnabled();
  const { mutateAsync: enrollCourse, isPending: isEnrolling } = useEnrollCourse();
  const {
    course,
    isAdminExperience,
    canEditCourse,
    isCourseStudentModeActive,
    isEffectiveStudentExperience,
  } = useCourseAccessProvider();

  const isGroupManager = hasPermission(
    currentUser?.permissions ?? [],
    PERMISSIONS.MANAGED_GROUP_RESULTS_READ,
  );

  const isDraftCourse = course.status === COURSE_STATUSES.DRAFT;

  const handleEnrollCourse = async () => {
    await enrollCourse({ id: course.id });
    await Promise.all([
      queryClient.invalidateQueries(courseQueryOptions(course.id)),
      queryClient.invalidateQueries(courseQueryOptions(id)),
      queryClient.invalidateQueries(topCoursesQueryOptions({ language })),
      queryClient.invalidateQueries(availableCoursesQueryOptions({ language })),
      queryClient.invalidateQueries(studentCoursesQueryOptions({ language })),
    ]);
    onEnrollmentCompleted();
  };

  const continueLearningButton = (
    <Button
      data-testid={COURSE_OVERVIEW_HANDLES.START_LEARNING_BUTTON}
      size="lg"
      onClick={onContinueLearning}
      className={cn("flex items-center gap-2 shadow-2xl", ACTION_BUTTON_CLASS_NAME)}
    >
      <Play className="size-4 shrink-0" fill="currentColor" />

      <span className={ACTION_LABEL_CLASS_NAME}>
        {t("modernCourseView.overview.continueLearning")}
      </span>
    </Button>
  );

  const renderPrimaryAction = () => {
    // Editors in learning mode study the course like a learner; they leave learning mode from the
    // banner above the page.
    if (canEditCourse && isCourseStudentModeActive) return continueLearningButton;

    if (isAdminExperience) {
      const learningModeButton = (
        <Button
          data-testid={COURSE_OVERVIEW_HANDLES.STUDENT_MODE_BUTTON}
          disabled={isTogglingLearningMode || isDraftCourse}
          size="lg"
          onClick={onToggleLearningMode}
          className={cn(
            "flex items-center gap-2 shadow-2xl transition disabled:opacity-50",
            ACTION_BUTTON_CLASS_NAME,
          )}
        >
          <GraduationCap className="size-4 shrink-0" />

          <span className={ACTION_LABEL_CLASS_NAME}>
            {t("modernCourseView.learningMode.enter")}
          </span>
        </Button>
      );

      if (isDraftCourse) {
        return (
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
        );
      }

      return learningModeButton;
    }

    if (!course.enrolled) {
      if (isGroupManager) return null;

      if (!currentUser) {
        const registerPath = isRegistrationEnabled ? "/auth/register" : "/auth/login";

        return (
          <Link
            className="max-w-full"
            data-testid={COURSE_OVERVIEW_HANDLES.LOGIN_ENROLL_LINK}
            to={`${registerPath}?returnTo=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
          >
            <Button
              size="lg"
              className={cn("flex items-center gap-2 shadow-2xl", ACTION_BUTTON_CLASS_NAME)}
            >
              <GraduationCap className="size-4 shrink-0" />
              <span className={ACTION_LABEL_CLASS_NAME}>
                {t("studentCourseView.sideSection.button.enrollCourse")}
              </span>
            </Button>
          </Link>
        );
      }

      return (
        <Button
          data-testid={COURSE_OVERVIEW_HANDLES.ENROLL_BUTTON}
          disabled={isEnrolling}
          size="lg"
          onClick={() => void handleEnrollCourse()}
          className={cn("flex items-center gap-2 shadow-2xl", ACTION_BUTTON_CLASS_NAME)}
        >
          <GraduationCap className="size-4 shrink-0" />
          <span className={ACTION_LABEL_CLASS_NAME}>
            {t("studentCourseView.sideSection.button.enrollCourse")}
          </span>
        </Button>
      );
    }

    if (isCourseAttemptCompleted(course)) return null;

    return continueLearningButton;
  };

  return (
    <div
      data-testid={COURSE_OVERVIEW_HANDLES.ACTIONS}
      className="flex flex-wrap items-center gap-2 sm:gap-3"
    >
      {renderPrimaryAction()}
      {isEffectiveStudentExperience && !course.learningState?.repetition && (
        <CourseRepetition course={course} />
      )}
    </div>
  );
}
