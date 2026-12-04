import { useTranslation } from "react-i18next";
import { match, P } from "ts-pattern";

import { LESSON_STATUS_TO_PROGRESS } from "~/components/Badges/ProgressBadge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";
import { getLessonTypeTranslationKey } from "~/modules/Courses/CourseView/lessonTypes";
import { formatLessonClockDuration } from "~/modules/Courses/utils/formatDuration";

import { COURSE_TOC_HANDLES } from "../../../../e2e/data/courses/handles";
import { LESSON_PROGRESS_STATUSES } from "../Lesson/types";

import { LessonProgressCircle } from "./components/LessonProgressCircle";
import { LessonTypeLineIcon } from "./components/LessonTypeLineIcon";

import type { Lesson } from "./CourseChapter";
import type { ProgressStatus } from "../Lesson/types";

type CourseChapterLessonProps = {
  lesson: Lesson;
  allowPreviewAccess?: boolean;
};

export const CourseChapterLesson = ({
  lesson,
  allowPreviewAccess = true,
}: CourseChapterLessonProps) => {
  const { t } = useTranslation();
  const { isCourseStudentModeActive, isPreviewMode } = useCourseAccessProvider();

  const hasPreviewAccess = allowPreviewAccess && isPreviewMode;
  const hasAccess = hasPreviewAccess || lesson.hasAccess;

  const shouldIgnoreEnrollmentBlockedStatus =
    isCourseStudentModeActive &&
    lesson.hasAccess &&
    lesson.status === LESSON_PROGRESS_STATUSES.BLOCKED;

  const effectiveStatus = shouldIgnoreEnrollmentBlockedStatus
    ? LESSON_PROGRESS_STATUSES.NOT_STARTED
    : lesson.status;

  const badgeProgress: ProgressStatus = match({ hasPreviewAccess, hasAccess })
    .with({ hasPreviewAccess: true }, () => LESSON_PROGRESS_STATUSES.NOT_STARTED)
    .with({ hasAccess: true }, () => effectiveStatus)
    .otherwise(() => LESSON_PROGRESS_STATUSES.BLOCKED);
  const lessonTypeLabel = t(getLessonTypeTranslationKey(lesson.type), {
    defaultValue: lesson.type,
  });

  const progress = LESSON_STATUS_TO_PROGRESS[badgeProgress];
  const lessonMeta = match(lesson)
    .with({ quizQuestionCount: P.number.positive() }, ({ quizQuestionCount }) =>
      t("courseChapterView.other.questionCount", { count: quizQuestionCount }),
    )
    .with({ estimatedDurationSeconds: P.number.positive() }, ({ estimatedDurationSeconds }) =>
      formatLessonClockDuration(estimatedDurationSeconds),
    )
    .otherwise(() => null);

  const lessonTypeIcon = (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className="grid place-items-center"
            role="img"
            aria-label={lessonTypeLabel}
            data-testid={COURSE_TOC_HANDLES.lessonTypeIcon(lesson.id)}
          >
            <LessonTypeLineIcon type={lesson.type} />
          </span>
        </TooltipTrigger>
        <TooltipContent
          data-testid={COURSE_TOC_HANDLES.lessonTypeTooltip(lesson.id)}
          data-lesson-type={lesson.type}
        >
          {lessonTypeLabel}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );

  const lessonElement = (
    <div
      data-testid={COURSE_TOC_HANDLES.lesson(lesson.id)}
      className="group/lesson flex w-full items-center gap-x-mds-16 py-mds-4 text-left md:gap-x-mds-24"
    >
      {/* As wide as the chapter's 40px arrow button, so lesson titles line up with the chapter title. */}
      <span className="flex w-10 shrink-0 justify-center">
        {isPreviewMode ? (
          <span className="grid size-7 place-items-center rounded-full bg-primary-700 text-mds-text-inverse">
            <LessonTypeLineIcon type={lesson.type} className="size-mds-icon-sm" />
          </span>
        ) : (
          <LessonProgressCircle progress={progress} />
        )}
      </span>
      {!isPreviewMode && (
        <span className="sr-only">{t(`courseChapterView.legend.${progress}`)}</span>
      )}
      <p
        className={cn(
          "min-w-0 flex-1 break-words text-sm font-semibold text-mds-text transition-colors duration-mds-control",
          hasAccess && "group-hover/lesson:text-primary-700",
        )}
        data-testid={COURSE_TOC_HANDLES.LESSON_TITLE}
      >
        {lesson.title}
      </p>
      <span className="flex shrink-0 items-center gap-x-mds-8 text-sm text-mds-text-muted">
        {lessonTypeIcon}
        {lessonMeta && <span className="whitespace-nowrap">{lessonMeta}</span>}
      </span>
    </div>
  );

  if (!hasAccess) {
    return (
      <button type="button" className="flex w-full cursor-not-allowed">
        {lessonElement}
      </button>
    );
  }

  return lessonElement;
};
