import { Link, useNavigate, useParams } from "@remix-run/react";
import { COURSE_ORIGIN_TYPES } from "@repo/shared";
import { find } from "lodash-es";
import { ArrowDown, CircleDollarSign, Eye, SquarePen } from "lucide-react";
import { Fragment, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { Icon } from "~/components/Icon";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion";
import { Button } from "~/components/ui/button";
import { StatusBadge } from "~/components/ui/status-badge";
import { formatWithPlural } from "~/lib/utils";
import { EDIT_COURSE_LESSON_SEARCH_PARAM } from "~/modules/Admin/EditCourse/EditCourse.types";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";
import { CourseChapterLesson } from "~/modules/Courses/CourseView/CourseChapterLesson";
import { ChapterLessonInserter } from "~/modules/Courses/Lesson/ChapterLessonInserter";
import { lessonPrototypeEnabled } from "~/modules/Courses/Lesson/lessonPrototype";
import { LESSON_PROGRESS_STATUSES } from "~/modules/Courses/Lesson/types";
import { isResumableLessonStatus } from "~/modules/Courses/Lesson/utils";
import { formatNumberToTwoDigits } from "~/utils/formatNumberToTwoDigits";

import { COURSE_TOC_HANDLES } from "../../../../e2e/data/courses/handles";

import type { GetCourseResponse } from "~/api/generated-api";

export type Lesson = GetCourseResponse["data"]["chapters"][0]["lessons"][0] & {
  hasAccess: boolean;
};
type Chapter = GetCourseResponse["data"]["chapters"][0] & { lessons: Lesson[] };
type CourseChapterProps = {
  chapter: Chapter;
};

export const CourseChapter = ({ chapter }: CourseChapterProps) => {
  const { t } = useTranslation();
  const { id: courseSlug } = useParams();
  const { data: currentUser } = useCurrentUser();
  const {
    course: { id: courseId, enrolled, originType, priceInCents },
    isAdminExperience,
    isCourseStudentModeActive,
    isPreviewMode,
  } = useCourseAccessProvider();
  // Same rule as the "Edit content" button: course editors outside learning mode, except exports.
  const canEditLessons = isAdminExperience && originType !== COURSE_ORIGIN_TYPES.EXPORTED;
  const isPaidCourse = priceInCents !== 0;
  const isPublicVisitor = !currentUser;
  const freemiumBadgeCopyKey = isPaidCourse ? "free" : "public";
  const freemiumBadgeIcon = isPaidCourse ? CircleDollarSign : Eye;
  const freemiumBadgeVariant = isPaidCourse ? "success" : "brand";
  const lessonText = formatWithPlural(
    chapter.lessonCount ?? 0,
    t("courseChapterView.other.lesson"),
    t("courseChapterView.other.lessons"),
  );
  const quizText = formatWithPlural(
    chapter.quizCount ?? 0,
    t("courseChapterView.other.quiz"),
    t("courseChapterView.other.quizzes"),
  );
  const hasAccessToChapter =
    isPreviewMode || chapter.lessons.some((lesson: Lesson) => lesson.hasAccess);
  const lessons = useMemo(() => chapter?.lessons || [], [chapter?.lessons]);

  const navigate = useNavigate();

  const hasPublicVisitorLessonAccess = (lesson: Lesson) =>
    Boolean(isPublicVisitor && chapter.isFreemium && lesson.type === "content");

  const hasPlayableChapterAccess = isPublicVisitor
    ? lessons.some(hasPublicVisitorLessonAccess)
    : chapter.isFreemium && hasAccessToChapter;

  const playChapter = (chapter: CourseChapterProps["chapter"]) => {
    const accessibleLessons = isPublicVisitor
      ? chapter.lessons.filter(hasPublicVisitorLessonAccess)
      : chapter.lessons;

    if (!accessibleLessons.length) return;

    const firstNotStartedLesson = find(
      accessibleLessons,
      (lesson) => lesson.status === LESSON_PROGRESS_STATUSES.NOT_STARTED,
    )?.id;

    const firstInProgressLesson = find(accessibleLessons, (lesson) =>
      isResumableLessonStatus(lesson.status),
    )?.id;

    const lessonToPlay = firstInProgressLesson ?? firstNotStartedLesson ?? accessibleLessons[0].id;

    return navigate(`lesson/${lessonToPlay}`);
  };

  const chapterNumber = formatNumberToTwoDigits(chapter.displayOrder);
  const chapterSummary = [lessonText, quizText].filter(Boolean).join(" • ");

  return (
    <Accordion type="single" collapsible>
      <AccordionItem
        value={chapter.id}
        className="transition-colors duration-mds-control data-[state=open]:bg-mds-bg-page"
      >
        <AccordionTrigger
          data-testid={COURSE_TOC_HANDLES.chapter(chapter.id)}
          className="group/chapter w-full gap-x-mds-16 px-mds-16 py-mds-24 text-start focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] md:gap-x-mds-24 md:px-mds-24"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-mds-field border border-primary-200 bg-mds-bg-surface text-primary-400 transition-colors duration-mds-control group-hover/chapter:border-primary-400 group-hover/chapter:text-primary-700 group-data-[state=open]/chapter:border-primary-700 group-data-[state=open]/chapter:text-primary-700">
            <ArrowDown
              aria-hidden
              className="size-mds-icon-md transition-transform duration-mds-element group-data-[state=open]/chapter:rotate-180"
            />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-y-mds-4">
            <span className="font-mds-display text-base font-semibold text-mds-text md:text-xl">
              {chapterNumber} · {chapter.title}
            </span>
            {chapterSummary && (
              <span className="text-sm text-mds-text-muted">{chapterSummary}</span>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-x-mds-12">
            {chapter.isFreemium && (
              <StatusBadge variant={freemiumBadgeVariant} icon={freemiumBadgeIcon}>
                {t(`courseChapterView.other.${freemiumBadgeCopyKey}`)}
              </StatusBadge>
            )}
            {!isPreviewMode && (
              <span className="body-sm whitespace-nowrap text-mds-text-muted">
                {chapter.completedLessonCount ?? 0}/{chapter.lessonCount}
              </span>
            )}
          </span>
        </AccordionTrigger>
        <AccordionContent>
          <div className="flex flex-col gap-y-mds-8 px-mds-16 pb-mds-24 md:px-mds-24">
            {lessons?.map((lesson: Lesson) => {
              if (!lesson) return null;

              const publicVisitorLessonAccess = hasPublicVisitorLessonAccess(lesson);
              const lessonWithPublicAccess = {
                ...lesson,
                hasAccess: isPublicVisitor ? publicVisitorLessonAccess : Boolean(lesson.hasAccess),
              };

              const hasCourseLearningAccess =
                publicVisitorLessonAccess ||
                (!isPublicVisitor && (chapter.isFreemium || enrolled || isCourseStudentModeActive));

              const canOpenLesson =
                (isPreviewMode && !isPublicVisitor) ||
                (hasCourseLearningAccess && lessonWithPublicAccess.hasAccess);

              const lessonRow = canOpenLesson ? (
                <Link to={`/course/${courseSlug}/lesson/${lesson.id}`} className="min-w-0 flex-1">
                  <CourseChapterLesson
                    lesson={lessonWithPublicAccess}
                    allowPreviewAccess={!isPublicVisitor}
                  />
                </Link>
              ) : (
                <div className="min-w-0 flex-1">
                  <CourseChapterLesson
                    lesson={lessonWithPublicAccess}
                    allowPreviewAccess={!isPublicVisitor}
                  />
                </div>
              );

              if (!canEditLessons) return <Fragment key={lesson.id}>{lessonRow}</Fragment>;

              return (
                <div key={lesson.id} className="group/lesson-row flex items-center gap-x-mds-8">
                  {lessonRow}
                  <Link
                    to={`/admin/beta-courses/${courseId}?${EDIT_COURSE_LESSON_SEARCH_PARAM}=${lesson.id}`}
                    aria-label={t("courseChapterView.other.editLesson", { title: lesson.title })}
                    className="grid size-8 shrink-0 place-items-center rounded-mds-field-sm text-mds-text-muted transition-colors duration-mds-control hover:bg-mds-bg-subtle hover:text-mds-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] group-hover/lesson-row:bg-mds-bg-subtle group-hover/lesson-row:text-mds-text"
                  >
                    <SquarePen aria-hidden className="size-mds-icon-md" />
                  </Link>
                </div>
              );
            })}
            {/* Edit mode only (never in learning mode): add a lesson to this chapter. */}
            {lessonPrototypeEnabled && canEditLessons && courseSlug && (
              <ChapterLessonInserter
                courseSlug={courseSlug}
                chapterId={chapter.id}
                routeLessonId={lessons[0]?.id}
                itemAs="div"
              />
            )}
            {hasPlayableChapterAccess && (
              <Button
                variant="primary"
                className="mt-mds-16 gap-2 self-start"
                onClick={() => playChapter(chapter)}
              >
                <Icon name="Play" className="size-4" />
                {t("studentCoursesView.button.playChapter")}
              </Button>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
};
