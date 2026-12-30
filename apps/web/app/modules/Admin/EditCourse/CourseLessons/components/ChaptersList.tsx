import * as Switch from "@radix-ui/react-switch";
import { useParams } from "@remix-run/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useChangeChapterDisplayOrder } from "~/api/mutations/admin/changeChapterDisplayOrder";
import { useUpdateLessonFreemiumStatus } from "~/api/mutations/admin/useUpdateLessonFreemiumStatus";
import { COURSE_QUERY_KEY } from "~/api/queries/admin/useBetaCourse";
import { getCourseQueryKey } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";
import { draftIdOf, sameItemKeyOf } from "~/api/utils/courseDraftHandoff";
import { Icon } from "~/components/Icon";
import { type Sortable, SortableList } from "~/components/SortableList/SortableList";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { useLeaveModal } from "~/context/LeaveModalContext";
import { cn } from "~/lib/utils";
import { LessonCardList } from "~/modules/Admin/EditCourse/CourseLessons/components/LessonCardList";
import { REVIEW_CHANGE_KIND } from "~/modules/CourseAuthoring/review/curriculumReview.constants";
import {
  ReviewCardMarker,
  reviewAccentClass,
} from "~/modules/CourseAuthoring/review/ReviewChangeBadge";

import { CURRICULUM_HANDLES } from "../../../../../../e2e/data/curriculum/handles";
import { ContentTypes } from "../../EditCourse.types";

import {
  CHAPTER_FREEMIUM_DISABLED_REASON,
  getChapterFreemiumAccessState,
  type ChapterFreemiumDisabledReason,
} from "./chapterFreemiumAccess.utils";

import type { Chapter, Lesson } from "../../EditCourse.types";
import type { SupportedLanguages } from "@repo/shared";
import type React from "react";
import type { CurriculumReviewDecorations } from "~/modules/CourseAuthoring/review/curriculumReview.types";

const getDisabledFreemiumTooltipKey = (reason: ChapterFreemiumDisabledReason | null) => {
  if (reason === CHAPTER_FREEMIUM_DISABLED_REASON.COURSE_LOCKED) {
    return "adminCourseView.curriculum.chapter.other.freemiumDisabledLockedTooltip";
  }

  if (reason === CHAPTER_FREEMIUM_DISABLED_REASON.REQUIRES_CONTENT_LESSONS) {
    return "adminCourseView.curriculum.chapter.errors.freemiumRequiresContentLessons";
  }

  if (reason === CHAPTER_FREEMIUM_DISABLED_REASON.PUBLIC_REQUIRES_COURSE_ACCESS) {
    return "adminCourseView.curriculum.chapter.errors.publicRequiresCourseAccess";
  }

  return null;
};

interface ChapterCardProps {
  chapterNumber: number;
  chapter: Chapter;
  baseLanguageChapter?: Chapter;
  isOpen: boolean;
  setContentTypeToDisplay: (contentTypeToDisplay: string) => void;
  setSelectedChapter: (selectedChapter: Chapter | null) => void;
  setSelectedLesson: (selectedLesson: Lesson | null) => void;
  selectedChapter: Chapter | null;
  selectedLesson: Lesson | null;
  dragTrigger: React.ReactNode;
  openItem: string | undefined;
  setOpenItem: (value: string | undefined) => void;
  language: SupportedLanguages;
  baseLanguage: SupportedLanguages;
  isCourseGenerationLocked: boolean;
  isReadOnlyPreview?: boolean;
  onPreviewLessonSelect?: (chapter: Chapter, lesson: Lesson) => void;
  isPreviewLessonReady?: (lesson: Lesson) => boolean;
  review?: CurriculumReviewDecorations;
  coursePriceInCents?: number;
  unregisteredUserCoursesAccessibility: boolean;
}

const ChapterCard = ({
  chapterNumber,
  chapter,
  baseLanguageChapter,
  isOpen,
  setContentTypeToDisplay,
  setSelectedChapter,
  setSelectedLesson,
  selectedChapter,
  selectedLesson,
  dragTrigger,
  openItem,
  setOpenItem,
  language,
  baseLanguage,
  isCourseGenerationLocked,
  isReadOnlyPreview,
  onPreviewLessonSelect,
  isPreviewLessonReady,
  review,
  coursePriceInCents,
  unregisteredUserCoursesAccessibility,
}: ChapterCardProps) => {
  const reviewMarker = review?.chapter(chapter.id);
  const isRemovedInReview = reviewMarker?.kind === REVIEW_CHANGE_KIND.REMOVED;
  const { id: courseId } = useParams();

  const { mutateAsync: updateFreemiumStatus } = useUpdateLessonFreemiumStatus();
  const { openLeaveModal, isCurrentFormDirty, setIsLeavingContent } = useLeaveModal();
  const [isNewLesson, setIsNewLesson] = useState(false);
  const [pendingChapter, setPendingChapter] = useState<Chapter | null>(null);
  const { t } = useTranslation();
  const displayTitle = chapter.title || baseLanguageChapter?.title || "";
  const isUsingBaseLanguageTitle = !chapter.title && Boolean(baseLanguageChapter?.title);

  const isBaseLanguage = language === baseLanguage;
  const {
    isPaidCourse,
    isDisabled: isFreemiumSwitchDisabledByCourse,
    disabledReason,
  } = getChapterFreemiumAccessState({
    chapter,
    coursePriceInCents,
    isCourseGenerationLocked,
    unregisteredUserCoursesAccessibility,
  });
  const isFreemiumSwitchDisabled = Boolean(isReadOnlyPreview) || isFreemiumSwitchDisabledByCourse;

  const freemiumCopyKey = isPaidCourse ? "freemium" : "public";

  const freemiumSwitchLabel = t(`adminCourseView.curriculum.chapter.other.${freemiumCopyKey}`);
  const freemiumInfoTooltip = t(
    `adminCourseView.curriculum.chapter.other.${freemiumCopyKey}ToolTip`,
  );

  const disabledFreemiumTooltip = useMemo(() => {
    if (isReadOnlyPreview) {
      return t("courseAuthoring.livePreview.readOnly", {
        defaultValue: "Draft preview is read-only until you apply it.",
      });
    }

    const tooltipKey = getDisabledFreemiumTooltipKey(disabledReason);
    return tooltipKey ? t(tooltipKey) : null;
  }, [disabledReason, isReadOnlyPreview, t]);

  const addLessonLogic = useCallback(() => {
    if (isCourseGenerationLocked) return;

    setSelectedLesson(null);
    setContentTypeToDisplay(ContentTypes.SELECT_LESSON_TYPE);
    setSelectedChapter(chapter);
  }, [
    chapter,
    setContentTypeToDisplay,
    setSelectedChapter,
    setSelectedLesson,
    isCourseGenerationLocked,
  ]);

  const handleAddLessonClick = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();

      if (!isBaseLanguage || isCourseGenerationLocked) return;

      if (isCurrentFormDirty) {
        setIsNewLesson(true);
        openLeaveModal();
        return;
      }

      addLessonLogic();
    },
    [openLeaveModal, addLessonLogic, isCurrentFormDirty, isBaseLanguage, isCourseGenerationLocked],
  );

  const baseLanguageAddLessonButton = isReadOnlyPreview ? (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">
            <Button
              data-testid={CURRICULUM_HANDLES.addLessonButton(chapter.id)}
              variant="outline"
              onClick={handleAddLessonClick}
              disabled
            >
              <Icon name="Plus" className="mr-2 text-primary-800" />
              {t("adminCourseView.curriculum.lesson.button.addLesson")}
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent variant="black">{disabledFreemiumTooltip}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  ) : (
    <Button
      data-testid={CURRICULUM_HANDLES.addLessonButton(chapter.id)}
      variant="outline"
      onClick={handleAddLessonClick}
      disabled={!isBaseLanguage || isCourseGenerationLocked}
    >
      <Icon name="Plus" className="mr-2 text-primary-800" />
      {t("adminCourseView.curriculum.lesson.button.addLesson")}
    </Button>
  );

  const onClickChapterCard = useCallback(() => {
    if (isCourseGenerationLocked && !isReadOnlyPreview) return;

    if (isReadOnlyPreview) {
      setSelectedChapter(chapter);
      setSelectedLesson(null);
      return;
    }

    if (isCurrentFormDirty) {
      setPendingChapter(chapter);
      setIsLeavingContent(true);
      openLeaveModal();
      return;
    }

    setContentTypeToDisplay(ContentTypes.CHAPTER_FORM);
    setSelectedChapter(chapter);
    setSelectedLesson(null);
  }, [
    chapter,
    setContentTypeToDisplay,
    setSelectedChapter,
    openLeaveModal,
    isCurrentFormDirty,
    setIsLeavingContent,
    setSelectedLesson,
    isCourseGenerationLocked,
    isReadOnlyPreview,
  ]);

  const onAccordionClick = useCallback(
    (event: React.MouseEvent) => {
      setSelectedChapter(chapter);
      event.stopPropagation();
    },
    [chapter, setSelectedChapter],
  );

  useEffect(() => {
    if (!isCurrentFormDirty && pendingChapter) {
      onClickChapterCard();
      setPendingChapter(null);
      setIsLeavingContent(false);
    }
  }, [isCurrentFormDirty, pendingChapter, onClickChapterCard, setIsLeavingContent]);

  useEffect(() => {
    if (!isCurrentFormDirty && isNewLesson) {
      addLessonLogic();
      setIsNewLesson(false);
    }
  }, [isCurrentFormDirty, isNewLesson, addLessonLogic]);

  const onSwitchClick = useCallback(
    async (event: React.MouseEvent) => {
      event.stopPropagation();
      event.preventDefault();
      if (isFreemiumSwitchDisabled) return;

      const currentOpenState = openItem;

      try {
        await updateFreemiumStatus({
          chapterId: chapter.id,
          data: { isFreemium: !chapter.isFree },
        });
      } catch (error) {
        console.error("Failed to update chapter premium status:", error);
      } finally {
        await queryClient.invalidateQueries({ queryKey: [COURSE_QUERY_KEY, { id: courseId }] });
        if (courseId) {
          await queryClient.invalidateQueries({ queryKey: getCourseQueryKey(courseId, language) });
        }
        await queryClient.invalidateQueries({ queryKey: ["available-courses"] });
        setTimeout(() => {
          setOpenItem(currentOpenState);
        }, 0);
      }
    },
    [
      chapter,
      updateFreemiumStatus,
      courseId,
      openItem,
      setOpenItem,
      language,
      isFreemiumSwitchDisabled,
    ],
  );

  const sortableLessons: Sortable<Lesson>[] = useMemo(
    () => chapter.lessons.map((lesson) => ({ ...lesson, sortableId: lesson.id })),
    [chapter.lessons],
  );

  return (
    <AccordionItem key={chapter.id} data-chapter-id={chapter.id} value={chapter.id} className="p-0">
      <Card
        data-testid={CURRICULUM_HANDLES.chapterCard(chapter.id)}
        className={cn(
          "mb-4 flex h-full border p-4",
          {
            "border-primary-500": isOpen || selectedChapter?.id === chapter.id,
          },
          reviewAccentClass(reviewMarker?.kind),
        )}
        onClick={onClickChapterCard}
      >
        <div className="flex w-full">
          <div className="ml-2 flex min-w-0 flex-1 flex-col justify-between">
            <div className="flex items-center gap-x-3">
              {dragTrigger}
              <hgroup className="flex w-full flex-col-reverse">
                <h3
                  className={cn("body-base-md [overflow-wrap:anywhere]", {
                    "text-neutral-500": isUsingBaseLanguageTitle || isRemovedInReview,
                    "text-neutral-950": !isUsingBaseLanguageTitle && !isRemovedInReview,
                    "line-through": isRemovedInReview,
                  })}
                >
                  {displayTitle}
                  {reviewMarker?.previousTitle && (
                    <span className="body-sm ml-2 text-neutral-500 line-through">
                      {reviewMarker.previousTitle}
                    </span>
                  )}
                </h3>
                <div className="body-sm-md text-neutral-800">
                  {t("adminCourseView.curriculum.other.chapter")} {chapterNumber} •{" "}
                  {t("adminCourseView.curriculum.other.lessonNumber")} {chapter.lessons.length}
                </div>
              </hgroup>
              <ReviewCardMarker marker={reviewMarker} />
              <AccordionTrigger
                className="cursor-pointer p-2"
                data-testid={CURRICULUM_HANDLES.chapterAccordion(chapter.id)}
                onClick={onAccordionClick}
              >
                <Icon name={isOpen ? "ArrowUp" : "ArrowDown"} className="text-gray-600" />
              </AccordionTrigger>
            </div>
            <AccordionContent className="mt-2 text-gray-700">
              <LessonCardList
                lessons={sortableLessons}
                selectedLesson={selectedLesson}
                setSelectedLesson={setSelectedLesson}
                setContentTypeToDisplay={setContentTypeToDisplay}
                setSelectedChapter={setSelectedChapter}
                chapter={chapter}
                baseLanguageChapter={baseLanguageChapter}
                isCourseGenerationLocked={isCourseGenerationLocked}
                isReadOnlyPreview={isReadOnlyPreview}
                onPreviewLessonSelect={onPreviewLessonSelect}
                isPreviewLessonReady={isPreviewLessonReady}
                review={review}
              />
            </AccordionContent>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-y-3">
              <div
                className={cn("flex items-center space-x-2", {
                  "ml-9": !isOpen || chapter.lessons.length === 0,
                })}
              >
                {!isBaseLanguage ? (
                  <TooltipProvider delayDuration={0}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span>
                          <Button
                            data-testid={CURRICULUM_HANDLES.addLessonButton(chapter.id)}
                            variant="outline"
                            onClick={handleAddLessonClick}
                            disabled
                          >
                            <Icon name="Plus" className="mr-2 text-primary-800" />
                            {t("adminCourseView.curriculum.lesson.button.addLesson")}
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent
                        side="top"
                        align="center"
                        className="rounded bg-black px-2 py-1 text-sm text-white shadow-md"
                      >
                        {t("adminCourseView.curriculum.lesson.button.addLessonDisabledTooltip")}
                        <TooltipArrow className="fill-black" />
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : (
                  baseLanguageAddLessonButton
                )}
              </div>

              <div className="flex items-center gap-x-2">
                <TooltipProvider delayDuration={0}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex">
                        <Switch.Root
                          data-testid={CURRICULUM_HANDLES.chapterFreemiumSwitch(chapter.id)}
                          className={cn("relative h-6 w-11 rounded-full transition-colors", {
                            "bg-primary-500": chapter.isFree,
                            "bg-gray-200": !chapter.isFree,
                            "cursor-not-allowed opacity-60": isFreemiumSwitchDisabled,
                            "cursor-pointer": !isFreemiumSwitchDisabled,
                          })}
                          id="freemiumToggle"
                          onClick={onSwitchClick}
                          checked={chapter.isFree}
                          disabled={isFreemiumSwitchDisabled}
                        >
                          <Switch.Thumb
                            className={cn(
                              "block size-4 translate-x-1 transform rounded-full bg-white transition-transform",
                              chapter.isFree ? "translate-x-6" : "",
                            )}
                          />
                        </Switch.Root>
                      </span>
                    </TooltipTrigger>
                    {disabledFreemiumTooltip && (
                      <TooltipContent
                        side="top"
                        align="center"
                        className="max-w-72 rounded bg-black px-2 py-1 text-sm text-white shadow-md"
                      >
                        {disabledFreemiumTooltip}
                        <TooltipArrow className="fill-black" />
                      </TooltipContent>
                    )}
                  </Tooltip>
                </TooltipProvider>
                <span className="body-sm-md text-neutral-950">{freemiumSwitchLabel}</span>
                <TooltipProvider delayDuration={0}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>
                        <Icon name="Info" className="h-auto w-6 cursor-default text-neutral-800" />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      align="center"
                      className="rounded bg-black px-2 py-1 text-sm text-white shadow-md"
                    >
                      {freemiumInfoTooltip}
                      <TooltipArrow className="fill-black" />
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </AccordionItem>
  );
};

type ChaptersListProps = {
  chapters: Sortable<Chapter>[];
  baseLanguageChapters?: Chapter[];
  setContentTypeToDisplay: (contentTypeToDisplay: string) => void;
  setSelectedChapter: (selectedChapter: Chapter | null) => void;
  setSelectedLesson: (selectedLesson: Lesson | null) => void;
  selectedChapter: Chapter | null;
  selectedLesson: Lesson | null;
  canRefetchChapterList: boolean;
  isLeaveModalOpen?: boolean;
  language: SupportedLanguages;
  baseLanguage: SupportedLanguages;
  isCourseGenerationLocked: boolean;
  isReadOnlyPreview?: boolean;
  onPreviewLessonSelect?: (chapter: Chapter, lesson: Lesson) => void;
  isPreviewLessonReady?: (lesson: Lesson) => boolean;
  review?: CurriculumReviewDecorations;
  coursePriceInCents?: number;
  unregisteredUserCoursesAccessibility: boolean;
};

/** A chapter copied into a newly started draft is shown by its copy's ID. */
const inDraftIfCopied = (chapterId: string | undefined) =>
  (chapterId && draftIdOf(chapterId)) || chapterId;

function getChapterWithLatestLesson(chapters: Chapter[]): string | null {
  let latestTime = 0;
  let latestChapterId: string | null = null;

  chapters.map((chapter) => {
    const chapterTime = chapter.updatedAt ? new Date(chapter.updatedAt).getTime() : 0;

    chapter.lessons.map((lesson) => {
      const lessonTime = new Date(lesson.updatedAt).getTime();
      if (lessonTime > latestTime) {
        latestTime = lessonTime;
        latestChapterId = chapter.id;
      }
    });

    if (chapterTime > latestTime) {
      latestTime = chapterTime;
      latestChapterId = chapter.id;
    }
  });

  return latestChapterId;
}

const ChaptersList = ({
  chapters,
  baseLanguageChapters,
  setContentTypeToDisplay,
  setSelectedChapter,
  setSelectedLesson,
  selectedChapter,
  selectedLesson,
  canRefetchChapterList,
  baseLanguage,
  language,
  isCourseGenerationLocked,
  isReadOnlyPreview,
  onPreviewLessonSelect,
  isPreviewLessonReady,
  review,
  coursePriceInCents,
  unregisteredUserCoursesAccessibility,
}: ChaptersListProps) => {
  const { id: courseId } = useParams();
  const [openItem, setOpenItem] = useState<string | undefined>(undefined);
  const { mutate: changeChapterDisplayOrder } = useChangeChapterDisplayOrder();
  const chapterId = getChapterWithLatestLesson(chapters ?? []);

  const [orderedChapters, setOrderedChapters] = useState(chapters);
  const shownOpenItem = (chapters ?? []).some(({ id }) => id === openItem)
    ? openItem
    : inDraftIfCopied(openItem);

  useEffect(() => setOrderedChapters(chapters), [chapters]);

  useEffect(() => {
    if (shownOpenItem !== openItem) setOpenItem(shownOpenItem);
  }, [openItem, shownOpenItem]);

  const reviewOpenChapterId = review?.openChapterId;
  useEffect(() => {
    if (reviewOpenChapterId) setOpenItem(reviewOpenChapterId);
  }, [reviewOpenChapterId]);

  useEffect(() => {
    if (canRefetchChapterList) {
      chapterId && setOpenItem(chapterId);
    }
  }, [chapters, canRefetchChapterList, chapterId]);

  const handleChapterOrderChange = useCallback(
    (updatedItems: Sortable<Chapter>[], newChapterPosition: number, newDisplayOrder: number) => {
      if (!courseId || isCourseGenerationLocked) return;

      setOrderedChapters(updatedItems);
      changeChapterDisplayOrder({
        courseId,
        chapter: {
          chapterId: updatedItems[newChapterPosition].sortableId,
          displayOrder: newDisplayOrder,
        },
      });
    },
    [courseId, changeChapterDisplayOrder, isCourseGenerationLocked],
  );

  if (!chapters) return;

  return (
    <Accordion
      data-testid={CURRICULUM_HANDLES.CHAPTER_LIST}
      type="single"
      collapsible
      value={shownOpenItem}
      onValueChange={setOpenItem}
      defaultValue={shownOpenItem}
    >
      <SortableList
        items={orderedChapters}
        getItemKey={sameItemKeyOf}
        onChange={handleChapterOrderChange}
        className="grid grid-cols-1"
        renderItem={(chapter) => (
          <SortableList.Item id={chapter.sortableId} data-id={chapter.id}>
            <ChapterCard
              key={chapter.sortableId}
              chapterNumber={orderedChapters.findIndex((item) => item.id === chapter.id) + 1}
              chapter={chapter}
              baseLanguageChapter={baseLanguageChapters?.find(({ id }) => id === chapter.id)}
              isOpen={shownOpenItem === chapter.sortableId}
              setContentTypeToDisplay={setContentTypeToDisplay}
              setSelectedChapter={setSelectedChapter}
              setSelectedLesson={setSelectedLesson}
              selectedLesson={selectedLesson}
              selectedChapter={selectedChapter}
              setOpenItem={setOpenItem}
              openItem={shownOpenItem}
              language={language}
              baseLanguage={baseLanguage}
              isCourseGenerationLocked={isCourseGenerationLocked}
              isReadOnlyPreview={isReadOnlyPreview}
              onPreviewLessonSelect={onPreviewLessonSelect}
              isPreviewLessonReady={isPreviewLessonReady}
              review={review}
              coursePriceInCents={coursePriceInCents}
              unregisteredUserCoursesAccessibility={unregisteredUserCoursesAccessibility}
              dragTrigger={
                isReadOnlyPreview ? (
                  <span className="size-6 shrink-0" aria-hidden="true" />
                ) : (
                  <SortableList.DragHandle>
                    <Icon
                      data-testid={CURRICULUM_HANDLES.chapterDragHandle(chapter.id)}
                      name="DragAndDropIcon"
                      className="cursor-move"
                    />
                  </SortableList.DragHandle>
                )
              }
            />
          </SortableList.Item>
        )}
      />
    </Accordion>
  );
};

export default ChaptersList;
