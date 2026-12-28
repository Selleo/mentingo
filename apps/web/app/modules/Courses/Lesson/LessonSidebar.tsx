import { Link, useLocation } from "@remix-run/react";
import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { LESSON_STATUS_TO_PROGRESS } from "~/components/Badges/ProgressBadge";
import CourseProgress from "~/components/CourseProgress";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { useLessonsSequence } from "~/hooks/useLessonsSequence";
import { cn } from "~/lib/utils";
import { LessonType } from "~/modules/Admin/EditCourse/EditCourse.types";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";
import { LessonTypeIcon } from "~/modules/Courses/CourseView/LessonTypeIcon";
import {
  CHAPTER_PROGRESS_STATUSES,
  getLessonTypeTranslationKey,
} from "~/modules/Courses/CourseView/lessonTypes";
import { isCourseAttemptCompleted } from "~/modules/Courses/utils/courseCompletion";
import { formatDuration } from "~/modules/Courses/utils/formatDuration";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";
import { getChaptersWithAccess } from "../utils";

import { ChapterLessonInserter } from "./ChapterLessonInserter";
import { ChapterProgressRing } from "./ChapterProgressRing";
import { useOptionalLessonEditor } from "./LessonEditorContext";
import { lessonPrototypeEnabled } from "./lessonPrototype";
import { LessonStateIcon } from "./LessonStateIcon";
import {
  LESSON_OUTLINE_STATES,
  LESSON_PROGRESS_STATUSES,
  type LessonOutlineState,
  type ProgressStatus,
} from "./types";
import { getCurrentChapterId, getLessonOutlineState } from "./utils";

import type { GetCourseResponse } from "~/api/generated-api";

type LessonSidebarProps = {
  course: GetCourseResponse["data"];
  lessonId: string;
  /** Fills the space it is given and scrolls inside it, instead of sticking to the page. */
  fillHeight?: boolean;
  /** The heading folds the contents away, e.g. to give the AI panel below more room. */
  collapsible?: boolean;
};

export const LessonSidebar = ({
  course,
  lessonId,
  fillHeight = false,
  collapsible = false,
}: LessonSidebarProps) => {
  const { t } = useTranslation();
  const { state } = useLocation();
  const editing = useOptionalLessonEditor()?.actions;
  const { isCourseStudentModeActive, isPreviewMode, isAdminExperience } = useCourseAccessProvider();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeChapter, setActiveChapter] = useState<string | undefined>(
    state?.chapterId ?? getCurrentChapterId(course, lessonId),
  );

  const { sequenceEnabled } = useLessonsSequence(course?.id);
  const shouldEnforceSequence = sequenceEnabled && !isPreviewMode;

  const chapters = useMemo(
    () => getChaptersWithAccess(course?.chapters || [], shouldEnforceSequence),
    [course?.chapters, shouldEnforceSequence],
  );

  useEffect(() => {
    setActiveChapter(state?.chapterId ?? getCurrentChapterId(course, lessonId));
  }, [state?.chapterId, lessonId, course]);

  const handleAccordionChange = (value: string | undefined) => {
    setActiveChapter(value);
  };

  if (!course) return null;

  const legendStates: { state: LessonOutlineState; label: string }[] = [
    {
      state: LESSON_OUTLINE_STATES.DONE,
      label: t("studentLessonView.sideSection.legend.completed"),
    },
    {
      state: LESSON_OUTLINE_STATES.CURRENT,
      label: t("studentLessonView.sideSection.legend.inProgress"),
    },
    { state: LESSON_OUTLINE_STATES.TODO, label: t("studentLessonView.sideSection.legend.todo") },
    {
      state: LESSON_OUTLINE_STATES.LOCKED,
      label: t("studentLessonView.sideSection.legend.locked"),
    },
  ];

  return (
    <TooltipProvider>
      <div
        data-testid={LEARNING_HANDLES.LESSON_SIDEBAR}
        className={cn("rounded-mds-card border border-mds-border bg-mds-bg-surface", {
          "lg:sticky lg:top-[calc(var(--top-bar-height)+var(--mds-space-16))] lg:max-h-[calc(100vh-var(--top-bar-height)-var(--mds-space-32))] lg:overflow-y-auto":
            !fillHeight,
          "min-h-0 overflow-y-auto": fillHeight,
        })}
      >
        <div className="flex flex-col gap-y-mds-16 p-mds-16">
          {/* Same type as the section headings in the side navigation. */}
          <h2 className="font-mds-display text-mds-button-sm font-semibold uppercase tracking-[var(--mds-text-label-tracking)] text-mds-text-muted">
            {collapsible ? (
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={() => setIsCollapsed((current) => !current)}
                className="flex w-full items-center justify-between gap-mds-8 rounded-mds-field uppercase transition-colors hover:text-mds-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
              >
                {t("common.tableOfContents")}
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0 transition-transform duration-mds-control",
                    !isCollapsed && "rotate-180",
                  )}
                />
              </button>
            ) : (
              t("common.tableOfContents")
            )}
          </h2>
          {!isCollapsed && (
            <>
              {/* Previews hide progress; skip it then, so it leaves no empty gap. */}
              {!isPreviewMode && (
                <CourseProgress
                  label={t("studentLessonView.sideSection.other.courseProgress")}
                  completedLessonCount={course.completedChapterCount ?? 0}
                  courseLessonCount={course.courseChapterCount ?? 0}
                  isCompleted={isCourseAttemptCompleted(course)}
                  completedSegmentClassName="bg-primary"
                />
              )}

              <div>
                {!isPreviewMode && (
                  <ul
                    aria-hidden="true"
                    className="mb-mds-12 flex flex-wrap gap-x-mds-16 gap-y-mds-8 text-mds-button-sm text-mds-text-muted"
                  >
                    {legendStates.map(({ state: outlineState, label }) => (
                      <li key={outlineState} className="inline-flex items-center gap-mds-8">
                        <LessonStateIcon state={outlineState} size="sm" />
                        {label}
                      </li>
                    ))}
                  </ul>
                )}

                <Accordion
                  type="single"
                  collapsible
                  value={activeChapter}
                  onValueChange={handleAccordionChange}
                  className="flex flex-col gap-y-mds-16"
                >
                  {chapters?.map(
                    ({
                      id,
                      title,
                      displayOrder,
                      lessons,
                      completedLessonCount,
                      chapterProgress = CHAPTER_PROGRESS_STATUSES.NOT_STARTED,
                    }) => {
                      const chapterStatus =
                        state?.chapterId === id &&
                        chapterProgress === CHAPTER_PROGRESS_STATUSES.NOT_STARTED
                          ? CHAPTER_PROGRESS_STATUSES.IN_PROGRESS
                          : chapterProgress;
                      const completedInChapter =
                        completedLessonCount ??
                        lessons.filter(
                          (lesson) => lesson.status === LESSON_PROGRESS_STATUSES.COMPLETED,
                        ).length;
                      const chapterStatusLabel = t(
                        `progressBadge.${LESSON_STATUS_TO_PROGRESS[chapterStatus]}`,
                      );
                      const chapterOutlineState = getLessonOutlineState(chapterStatus);
                      // Done and locked chapters show the state circle; every other chapter shows a
                      // ring with the share of completed lessons (an empty ring when none are done).
                      const chapterIcon = match(chapterOutlineState)
                        .with(
                          LESSON_OUTLINE_STATES.DONE,
                          LESSON_OUTLINE_STATES.LOCKED,
                          (outlineState) => (
                            <LessonStateIcon state={outlineState} label={chapterStatusLabel} />
                          ),
                        )
                        .otherwise(() => (
                          <ChapterProgressRing
                            percent={
                              lessons.length ? (completedInChapter / lessons.length) * 100 : 0
                            }
                            label={chapterStatusLabel}
                          />
                        ));

                      return (
                        <AccordionItem
                          value={id}
                          key={id}
                          className="-mx-mds-8 rounded-mds-field data-[state=open]:bg-mds-bg-page"
                        >
                          <AccordionTrigger className="group/chapter items-start gap-mds-12 rounded-mds-field px-mds-16 py-mds-12 text-start font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]">
                            {!isPreviewMode && chapterIcon}
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="text-mds-body-sm font-bold leading-[1.4] tracking-normal text-mds-text">
                                {displayOrder}. {title}
                              </span>
                              <span className="text-mds-button-sm text-mds-text-muted">
                                {t("studentLessonView.sideSection.chapterLessonCount", {
                                  completed: completedInChapter,
                                  total: lessons.length,
                                })}
                              </span>
                            </span>
                            {/* As tall as the title's first line, so the chevron sits centred on it. */}
                            <span className="flex h-[1.4em] shrink-0 items-center text-mds-body-sm">
                              <ChevronDown
                                aria-hidden="true"
                                className="size-4 text-mds-text-muted transition-transform duration-200 ease-out group-data-[state=open]/chapter:rotate-180"
                              />
                            </span>
                          </AccordionTrigger>
                          <AccordionContent>
                            <ol className="flex flex-col px-mds-8 pb-mds-8">
                              {lessons?.map(
                                ({
                                  id,
                                  title,
                                  status,
                                  type,
                                  hasAccess,
                                  estimatedDurationSeconds,
                                  quizQuestionCount,
                                }) => {
                                  const shouldIgnoreEnrollmentBlockedStatus =
                                    isCourseStudentModeActive &&
                                    hasAccess &&
                                    status === LESSON_PROGRESS_STATUSES.BLOCKED;

                                  const effectiveStatus = shouldIgnoreEnrollmentBlockedStatus
                                    ? LESSON_PROGRESS_STATUSES.NOT_STARTED
                                    : status;

                                  const isBlocked = match({
                                    isPreviewMode,
                                    shouldIgnoreEnrollmentBlockedStatus,
                                    hasAccess,
                                    status,
                                  })
                                    .with({ isPreviewMode: true }, () => false)
                                    .with(
                                      { shouldIgnoreEnrollmentBlockedStatus: true },
                                      () => false,
                                    )
                                    .with({ status: LESSON_PROGRESS_STATUSES.BLOCKED }, () => true)
                                    .with({ hasAccess: false }, () => true)
                                    .otherwise(() => false);

                                  const badgeStatus: ProgressStatus = isBlocked
                                    ? LESSON_PROGRESS_STATUSES.BLOCKED
                                    : effectiveStatus;
                                  const isCurrentLesson = lessonId === id;
                                  const typeLabel = t(getLessonTypeTranslationKey(type), {
                                    defaultValue: type,
                                  });

                                  return (
                                    <li key={id}>
                                      <Link
                                        to={isBlocked ? "#" : `/course/${course.slug}/lesson/${id}`}
                                        data-testid={LEARNING_HANDLES.lessonSidebarLessonItem(id)}
                                        aria-current={isCurrentLesson ? "page" : undefined}
                                        className={cn(
                                          "flex items-start gap-mds-12 rounded-mds-field p-mds-8 text-mds-body-sm leading-[1.4] tracking-normal text-mds-text-secondary hover:bg-mds-bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
                                          {
                                            "cursor-not-allowed": isBlocked,
                                            "bg-mds-bg-surface font-semibold text-mds-text shadow-sm":
                                              isCurrentLesson,
                                          },
                                        )}
                                      >
                                        {/* Edit mode and previews have no progress: the circle shows the lesson type. */}
                                        {isPreviewMode && (
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <span
                                                data-testid={LEARNING_HANDLES.lessonSidebarTypeIcon(
                                                  id,
                                                )}
                                                role="img"
                                                aria-label={typeLabel}
                                                className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-contrast"
                                              >
                                                <LessonTypeIcon type={type} className="size-3.5" />
                                              </span>
                                            </TooltipTrigger>
                                            <TooltipContent side="top">{typeLabel}</TooltipContent>
                                          </Tooltip>
                                        )}
                                        {!isPreviewMode && (
                                          <LessonStateIcon
                                            state={getLessonOutlineState(badgeStatus)}
                                            label={t(
                                              `progressBadge.${LESSON_STATUS_TO_PROGRESS[badgeStatus]}`,
                                            )}
                                            data-testid={
                                              isBlocked
                                                ? LEARNING_HANDLES.lessonSidebarBlockedIndicator(id)
                                                : undefined
                                            }
                                          />
                                        )}
                                        <span className="min-w-0 flex-1 break-words py-[2px]">
                                          {isAdminExperience &&
                                          isCurrentLesson &&
                                          editing?.routeId === id
                                            ? editing.savedTitle
                                            : title}
                                        </span>
                                        <span className="flex h-6 shrink-0 items-center gap-mds-8 whitespace-nowrap text-mds-button-sm font-normal text-mds-text-muted">
                                          {!isPreviewMode && (
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <span
                                                  data-testid={LEARNING_HANDLES.lessonSidebarTypeIcon(
                                                    id,
                                                  )}
                                                  className="flex size-4 items-center justify-center"
                                                  role="img"
                                                  aria-label={typeLabel}
                                                >
                                                  <LessonTypeIcon type={type} className="size-4" />
                                                </span>
                                              </TooltipTrigger>
                                              <TooltipContent side="top">
                                                {typeLabel}
                                              </TooltipContent>
                                            </Tooltip>
                                          )}
                                          {type !== LessonType.QUIZ &&
                                            Boolean(estimatedDurationSeconds) && (
                                              <span>
                                                {formatDuration(estimatedDurationSeconds, t)}
                                              </span>
                                            )}
                                          {type === LessonType.QUIZ &&
                                            Boolean(quizQuestionCount) && (
                                              <span>
                                                {t(
                                                  "studentLessonView.sideSection.quizQuestionCount",
                                                  {
                                                    count: quizQuestionCount ?? 0,
                                                  },
                                                )}
                                              </span>
                                            )}
                                        </span>
                                      </Link>
                                    </li>
                                  );
                                },
                              )}
                              {lessonPrototypeEnabled && isAdminExperience && (
                                <ChapterLessonInserter
                                  courseSlug={course.slug}
                                  chapterId={id}
                                  routeLessonId={lessons?.[0]?.id ?? lessonId}
                                  isCompact
                                />
                              )}
                            </ol>
                          </AccordionContent>
                        </AccordionItem>
                      );
                    },
                  )}
                </Accordion>
              </div>
            </>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
};
