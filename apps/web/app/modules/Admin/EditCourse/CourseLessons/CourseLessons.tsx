import { useParams, useSearchParams } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { fetchAuthoringReviewCourse } from "~/api/queries/fetchAuthoringReviewCourse";
import { draftIdOf } from "~/api/utils/courseDraftHandoff";
import { Icon } from "~/components/Icon";
import { Button } from "~/components/ui/button";
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { useToast } from "~/components/ui/use-toast";
import { useLeaveModal } from "~/context/LeaveModalContext";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";
import { UnsavedChangesExitGuard } from "~/modules/Admin/components/UnsavedChangesExitGuard";
import { CourseGenerationDrawer } from "~/modules/CourseAuthoring/CourseGenerationDrawer";
import { AUTHORING_OPERATION_TYPE } from "~/modules/CourseAuthoring/review/curriculumReview.constants";
import { CurriculumReviewWorkspace } from "~/modules/CourseAuthoring/review/CurriculumReviewWorkspace";
import { syncReviewPreview } from "~/modules/CourseAuthoring/review/syncReviewPreview";

import { CURRICULUM_HANDLES } from "../../../../../e2e/data/curriculum/handles";
import { ContentTypes, EDIT_COURSE_LESSON_SEARCH_PARAM } from "../EditCourse.types";

import ChaptersList from "./components/ChaptersList";
import { getContentTypeByLessonType } from "./components/courseLessonContentType.utils";
import CourseLessonEmptyState from "./components/CourseLessonEmptyState";
import { ReadOnlyFrame } from "./components/ReadOnlyFrame";
import { findCounterpartAtSamePosition, isCourseVersionSwitch } from "./CourseLessons.helpers";
import NewChapter from "./NewChapter/NewChapter";
import AiMentorLessonForm from "./NewLesson/AiMentorLessonForm/AiMentorLessonForm";
import SelectLessonType from "./NewLesson/components/SelectLessonType";
import ContentLessonForm from "./NewLesson/ContentLessonForm/ContentLessonForm";
import { EmbedLessonForm } from "./NewLesson/EmbedLessonForm/EmbedLessonForm";
import { LiveTrainingLessonForm } from "./NewLesson/LiveTrainingLessonForm/LiveTrainingLessonForm";
import QuizLessonForm from "./NewLesson/QuizLessonForm/QuizLessonForm";
import { ScormLessonForm } from "./NewLesson/ScormLessonForm/ScormLessonForm";

import type { Chapter, Lesson } from "../EditCourse.types";
import type { SupportedLanguages } from "@repo/shared";
import type { Sortable } from "~/components/SortableList/SortableList";
import type {
  CurriculumPreview,
  CurriculumPreviewActions,
} from "~/modules/CourseAuthoring/courseAuthoring.types";

interface CourseLessonsProps {
  chapters?: Chapter[];
  trustedCourseDescription?: string;
  baseLanguageChapters?: Chapter[];
  canRefetchChapterList: boolean;
  language: SupportedLanguages;
  baseLanguage: SupportedLanguages;
  showCourseGenerationButton: boolean;
  coursePriceInCents?: number;
  unregisteredUserCoursesAccessibility: boolean;
  /** Shows a published version: chapters and lessons open in their forms, but nothing changes. */
  isReadOnly?: boolean;
  /** The course's draft version, once one exists; tells a newly started draft apart from other version switches. */
  draftVersionId?: string | null;
}

const CourseLessons = ({
  chapters,
  trustedCourseDescription,
  baseLanguageChapters,
  canRefetchChapterList,
  language,
  baseLanguage,
  showCourseGenerationButton,
  coursePriceInCents,
  unregisteredUserCoursesAccessibility,
  isReadOnly = false,
  draftVersionId = null,
}: CourseLessonsProps) => {
  const [contentTypeToDisplay, setContentTypeToDisplay] = useState<string>(ContentTypes.EMPTY);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const { setIsLeavingContent, isCurrentFormDirty, openLeaveModal, setIsCurrectFormDirty } =
    useLeaveModal();
  const { id: courseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAuthoringDrawerOpen = searchParams.get("aiGeneration") === "true";
  const setAuthoringSession = useCallback(
    (sessionId: string) => {
      const next = new URLSearchParams(searchParams);
      next.set("sessionId", sessionId);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );
  /** Preserve the curriculum route and its other filters while toggling the generation drawer. */
  const setAuthoringDrawerOpen = useCallback(
    (open: boolean) => {
      const next = new URLSearchParams(searchParams);
      if (open) next.set("aiGeneration", "true");
      else next.delete("aiGeneration");
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );
  const { hasAccess: canUseCourseAuthoring } = usePermissions({
    all: [PERMISSIONS.COURSE_AI_GENERATION],
  });

  const [isNewChapter, setIsNewChapter] = useState(false);
  const [authoringCurriculumPreview, setAuthoringCurriculumPreview] =
    useState<CurriculumPreview | null>(null);
  const [curriculumPreviewActions, setCurriculumPreviewActions] =
    useState<CurriculumPreviewActions | null>(null);
  const { t } = useTranslation();
  const { toast } = useToast();
  const [reviewChapters, setReviewChapters] = useState<Chapter[] | null>(null);
  const reviewRequestRef = useRef(0);

  const handleCurriculumPreviewChange = useCallback((preview: CurriculumPreview | null) => {
    if (!preview) {
      setAuthoringCurriculumPreview(null);
      setCurriculumPreviewActions(null);
      return;
    }
    setAuthoringCurriculumPreview((activePreview) => syncReviewPreview(activePreview, preview));
  }, []);

  const handlePreviewProposalInCurriculum = useCallback(
    (preview: CurriculumPreview, actions: CurriculumPreviewActions) => {
      const requestId = ++reviewRequestRef.current;
      const openReview = (currentChapters: Chapter[] | null) => {
        if (requestId !== reviewRequestRef.current) return;
        setReviewChapters(currentChapters);
        setAuthoringCurriculumPreview(preview);
        setCurriculumPreviewActions(actions);
        setAuthoringDrawerOpen(false);
      };
      const insertsImage = preview.operations?.some(
        (operation) => operation.type === AUTHORING_OPERATION_TYPE.LESSON_IMAGE_INSERT,
      );
      if (!insertsImage) {
        openReview(null);
        return;
      }
      if (!courseId) {
        toast({ variant: "destructive", description: t("common.toast.somethingWentWrong") });
        return;
      }
      // The context bridge may have added IDs after this editor cached the plain body.
      // Pair the proposal with the fetched snapshot, rather than waiting for parent query renders.
      void fetchAuthoringReviewCourse(courseId, language).then(
        (course) => openReview(course.chapters as Chapter[]),
        () => {
          if (requestId !== reviewRequestRef.current) return;
          toast({ variant: "destructive", description: t("common.toast.somethingWentWrong") });
        },
      );
    },
    [courseId, language, setAuthoringDrawerOpen, t, toast],
  );

  /** Leaves review mode on the refreshed curriculum so the author sees the applied result. */
  const handleReviewApplied = useCallback(() => {
    setAuthoringCurriculumPreview(null);
    setCurriculumPreviewActions(null);
  }, []);

  /** Returns to the durable conversation without deciding or retaining the locked curriculum view. */
  const handleReturnToAuthoringChat = useCallback(() => {
    setAuthoringCurriculumPreview(null);
    setCurriculumPreviewActions(null);
    setAuthoringDrawerOpen(true);
  }, [setAuthoringDrawerOpen]);

  const isBaseLanguage = baseLanguage === language;
  const isCurriculumLocked = authoringCurriculumPreview !== null;
  const shouldShowAuthoringButton =
    !isReadOnly && isBaseLanguage && showCourseGenerationButton && canUseCourseAuthoring;
  const hasLessons = chapters?.some((chapter) => chapter.lessons.length > 0) ?? false;

  const baseLanguageLesson = useMemo(() => {
    if (!selectedChapter || !selectedLesson) return null;

    return (
      baseLanguageChapters
        ?.find(({ id }) => id === selectedChapter.id)
        ?.lessons.find(({ id }) => id === selectedLesson.id) ?? null
    );
  }, [baseLanguageChapters, selectedChapter, selectedLesson]);

  const baseLanguageChapter = useMemo(
    () => baseLanguageChapters?.find(({ id }) => id === selectedChapter?.id) ?? null,
    [baseLanguageChapters, selectedChapter?.id],
  );

  const shownVersionRef = useRef({ chapters, draftVersionId });

  useEffect(() => {
    if (!chapters) return;

    const shownVersion = shownVersionRef.current;
    const hasNewChapters = shownVersion.chapters !== chapters;
    if (hasNewChapters) shownVersionRef.current = { chapters, draftVersionId };

    const previousChapters = shownVersion.chapters ?? [];
    const hasSwitchedVersion = hasNewChapters && isCourseVersionSwitch(previousChapters, chapters);
    const hasEnteredNewDraft =
      hasSwitchedVersion && !shownVersion.draftVersionId && Boolean(draftVersionId);

    if (hasSwitchedVersion && !hasEnteredNewDraft) {
      setIsCurrectFormDirty(false);
      setSelectedChapter(null);
      setSelectedLesson(null);
      setContentTypeToDisplay(ContentTypes.EMPTY);
      return;
    }

    if (selectedChapter) {
      const updatedChapter =
        chapters.find((chapter) => chapter.id === selectedChapter.id) ??
        (hasEnteredNewDraft
          ? (chapters.find((chapter) => chapter.id === draftIdOf(selectedChapter.id)) ??
            findCounterpartAtSamePosition(previousChapters, chapters, selectedChapter.id))
          : undefined);

      if (updatedChapter) {
        setSelectedChapter(updatedChapter);

        if (selectedLesson) {
          const previousLessons =
            previousChapters.find(({ id }) => id === selectedChapter.id)?.lessons ?? [];
          const updatedLesson =
            updatedChapter.lessons.find((lesson) => lesson.id === selectedLesson.id) ??
            (hasEnteredNewDraft
              ? (updatedChapter.lessons.find(
                  (lesson) => lesson.id === draftIdOf(selectedLesson.id),
                ) ??
                findCounterpartAtSamePosition(
                  previousLessons,
                  updatedChapter.lessons,
                  selectedLesson.id,
                ))
              : undefined);

          if (updatedLesson) {
            setSelectedLesson(updatedLesson);
          }
        }
      }
    }
  }, [chapters, draftVersionId, selectedChapter, selectedLesson, setIsCurrectFormDirty]);

  useEffect(() => {
    reviewRequestRef.current += 1;
    setReviewChapters(null);
    setAuthoringCurriculumPreview(null);
    setCurriculumPreviewActions(null);
  }, [courseId, language]);

  useEffect(() => {
    if (!isCurriculumLocked) return;
    setContentTypeToDisplay(ContentTypes.EMPTY);
    setSelectedChapter(null);
    setSelectedLesson(null);
  }, [isCurriculumLocked]);

  const requestedLessonId = searchParams.get(EDIT_COURSE_LESSON_SEARCH_PARAM);

  useEffect(() => {
    if (!requestedLessonId || !chapters || isCurriculumLocked) return;

    const requestedChapter = chapters.find((chapter) =>
      chapter.lessons.some((lesson) => lesson.id === requestedLessonId),
    );
    const requestedLesson = requestedChapter?.lessons.find(
      (lesson) => lesson.id === requestedLessonId,
    );

    if (requestedChapter && requestedLesson) {
      setSelectedChapter(requestedChapter);
      setSelectedLesson(requestedLesson);
      setContentTypeToDisplay(getContentTypeByLessonType(requestedLesson.type));
    }

    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(EDIT_COURSE_LESSON_SEARCH_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [chapters, isCurriculumLocked, requestedLessonId, setSearchParams]);

  const addChapter = useCallback(() => {
    if (isCurriculumLocked) return;

    if (isCurrentFormDirty) {
      setIsLeavingContent(true);
      setIsNewChapter(true);
      openLeaveModal();
      return;
    }
    setContentTypeToDisplay(ContentTypes.CHAPTER_FORM);
    setSelectedChapter(null);
  }, [
    isCurrentFormDirty,
    setIsLeavingContent,
    setIsNewChapter,
    openLeaveModal,
    setContentTypeToDisplay,
    setSelectedChapter,
    isCurriculumLocked,
  ]);

  useEffect(() => {
    if (!isCurrentFormDirty && isNewChapter) {
      addChapter();
      setIsNewChapter(false);
    }
  }, [isCurrentFormDirty, isNewChapter, addChapter]);

  const renderContent = useMemo(() => {
    const contentMap: Record<string, JSX.Element | null> = {
      [ContentTypes.EMPTY]: <CourseLessonEmptyState />,
      [ContentTypes.CHAPTER_FORM]: (
        <NewChapter
          setContentTypeToDisplay={setContentTypeToDisplay}
          chapter={selectedChapter}
          baseLanguageChapter={baseLanguageChapter}
          language={language}
        />
      ),
      [ContentTypes.CONTENT_LESSON_FORM]: (
        <ContentLessonForm
          setContentTypeToDisplay={setContentTypeToDisplay}
          chapterToEdit={selectedChapter}
          lessonToEdit={selectedLesson}
          baseLanguageLesson={baseLanguageLesson}
          setSelectedLesson={setSelectedLesson}
          language={language}
        />
      ),
      [ContentTypes.SELECT_LESSON_TYPE]: (
        <SelectLessonType setContentTypeToDisplay={setContentTypeToDisplay} />
      ),
      [ContentTypes.QUIZ_FORM]: (
        <QuizLessonForm
          setContentTypeToDisplay={setContentTypeToDisplay}
          chapterToEdit={selectedChapter}
          lessonToEdit={selectedLesson}
          baseLanguageLesson={baseLanguageLesson}
          setSelectedLesson={setSelectedLesson}
          language={language}
          baseLanguage={baseLanguage}
        />
      ),
      [ContentTypes.AI_MENTOR_FORM]: (
        <AiMentorLessonForm
          setContentTypeToDisplay={setContentTypeToDisplay}
          chapterToEdit={selectedChapter}
          lessonToEdit={selectedLesson}
          baseLanguageLesson={baseLanguageLesson}
          setSelectedLesson={setSelectedLesson}
          language={language}
          baseLanguage={baseLanguage}
        />
      ),
      [ContentTypes.EMBED_FORM]: (
        <EmbedLessonForm
          lessonToEdit={selectedLesson}
          baseLanguageLesson={baseLanguageLesson}
          chapterToEdit={selectedChapter}
          setContentTypeToDisplay={setContentTypeToDisplay}
          setSelectedLesson={setSelectedLesson}
          language={language}
        />
      ),
      [ContentTypes.SCORM_LESSON_FORM]: (
        <ScormLessonForm
          lessonToEdit={selectedLesson}
          baseLanguageLesson={baseLanguageLesson}
          chapterToEdit={selectedChapter}
          setContentTypeToDisplay={setContentTypeToDisplay}
          setSelectedLesson={setSelectedLesson}
          language={language}
        />
      ),
      [ContentTypes.LIVE_TRAINING_LESSON_FORM]: (
        <LiveTrainingLessonForm
          lessonToEdit={selectedLesson}
          baseLanguageLesson={baseLanguageLesson}
          chapterToEdit={selectedChapter}
          setContentTypeToDisplay={setContentTypeToDisplay}
          setSelectedLesson={setSelectedLesson}
          language={language}
        />
      ),
    };
    return contentMap[contentTypeToDisplay] || null;
  }, [
    contentTypeToDisplay,
    selectedChapter,
    selectedLesson,
    baseLanguageLesson,
    baseLanguageChapter,
    language,
    baseLanguage,
  ]);

  const sortableChapters: Sortable<Chapter>[] = useMemo(
    () => chapters?.map((chapter) => ({ ...chapter, sortableId: chapter.id })) ?? [],
    [chapters],
  );
  const isAddChapterDisabled = !isBaseLanguage || isCurriculumLocked;

  const selectChapterReadOnly = useCallback((chapter: Chapter | null) => {
    setSelectedChapter(chapter);
    setContentTypeToDisplay(chapter ? ContentTypes.CHAPTER_FORM : ContentTypes.EMPTY);
  }, []);

  const selectLessonReadOnly = useCallback((chapter: Chapter, lesson: Lesson) => {
    setSelectedChapter(chapter);
    setSelectedLesson(lesson);
    setContentTypeToDisplay(getContentTypeByLessonType(lesson.type));
  }, []);
  const isLessonExitGuardEnabled = isCurrentFormDirty;

  return (
    <div
      data-testid={CURRICULUM_HANDLES.ROOT}
      className={cn(
        "flex basis-full flex-col gap-8 rounded-lg md:flex-row md:items-start",
        authoringCurriculumPreview && "md:flex-col md:items-stretch",
      )}
    >
      <UnsavedChangesExitGuard
        enabled={isLessonExitGuardEnabled}
        dialogTitle={t("adminCourseView.curriculum.lesson.other.leaveContentHeader")}
        message={t("adminCourseView.curriculum.lesson.other.leaveContentBody")}
        cancelLabel={t("adminCourseView.curriculum.lesson.other.leaveContentCancel")}
        leaveLabel={t("adminCourseView.curriculum.lesson.other.leaveContentDiscard")}
      />
      {authoringCurriculumPreview ? (
        <CurriculumReviewWorkspace
          key={authoringCurriculumPreview.proposalId}
          chapters={reviewChapters ?? chapters ?? []}
          trustedCourseDescription={trustedCourseDescription}
          preview={authoringCurriculumPreview}
          actions={curriculumPreviewActions}
          courseId={courseId}
          language={language}
          baseLanguage={baseLanguage}
          onExit={handleReturnToAuthoringChat}
          onApplied={handleReviewApplied}
        />
      ) : (
        <>
          <div className="flex w-full flex-col justify-between overflow-y-auto md:w-[480px] md:shrink-0 md:basis-[480px]">
            <div className="flex flex-col">
              <ChaptersList
                canRefetchChapterList={canRefetchChapterList}
                chapters={sortableChapters}
                baseLanguageChapters={baseLanguageChapters}
                setContentTypeToDisplay={setContentTypeToDisplay}
                setSelectedChapter={isReadOnly ? selectChapterReadOnly : setSelectedChapter}
                setSelectedLesson={setSelectedLesson}
                selectedChapter={selectedChapter}
                selectedLesson={selectedLesson}
                language={language}
                baseLanguage={baseLanguage}
                isCourseGenerationLocked={isCurriculumLocked || Boolean(isReadOnly)}
                isReadOnlyPreview={isReadOnly}
                onPreviewLessonSelect={isReadOnly ? selectLessonReadOnly : undefined}
                isPreviewLessonReady={isReadOnly ? () => true : undefined}
                coursePriceInCents={coursePriceInCents}
                unregisteredUserCoursesAccessibility={unregisteredUserCoursesAccessibility}
              />
            </div>
            <div
              className={cn(
                "mt-4 grid w-full gap-3",
                shouldShowAuthoringButton && courseId && "sm:grid-cols-2",
                isReadOnly && "hidden",
              )}
            >
              {!isBaseLanguage ? (
                <TooltipProvider delayDuration={0}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>
                        <Button
                          data-testid={CURRICULUM_HANDLES.ADD_CHAPTER_BUTTON}
                          onClick={addChapter}
                          disabled
                          className="w-full px-4 py-2"
                        >
                          <Icon name="Plus" className="mr-2" />
                          {t("adminCourseView.curriculum.chapter.button.addChapter")}
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      align="center"
                      className="rounded bg-black px-2 py-1 text-sm text-white shadow-md"
                    >
                      {t("adminCourseView.curriculum.chapter.button.addChapterDisabledTooltip")}
                      <TooltipArrow className="fill-black" />
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : (
                <Button
                  data-testid={CURRICULUM_HANDLES.ADD_CHAPTER_BUTTON}
                  onClick={addChapter}
                  disabled={isAddChapterDisabled}
                  className="w-full px-4 py-2"
                >
                  <Icon name="Plus" className="mr-2" />
                  {t("adminCourseView.curriculum.chapter.button.addChapter")}
                </Button>
              )}
              {shouldShowAuthoringButton && courseId && (
                <div>
                  <Button
                    onClick={() => setAuthoringDrawerOpen(true)}
                    type="button"
                    variant="outline"
                    className="w-full gap-2 rounded-lg px-4 py-2"
                    data-testid={CURRICULUM_HANDLES.COURSE_GENERATION_BUTTON}
                  >
                    <Icon name="WandSparkles" className="size-4" />
                    {t(
                      hasLessons
                        ? "courseAuthoring.openWorkspace"
                        : "courseAuthoring.createWorkspace",
                    )}
                  </Button>
                </div>
              )}
            </div>
          </div>
          <div className="min-w-0 flex-1 self-start md:sticky md:top-8">
            {isReadOnly ? (
              <ReadOnlyFrame testId={CURRICULUM_HANDLES.READ_ONLY_CONTENT}>
                {renderContent}
              </ReadOnlyFrame>
            ) : (
              renderContent
            )}
          </div>
        </>
      )}
      {shouldShowAuthoringButton && courseId && (
        <CourseGenerationDrawer
          key={`${courseId}:${language}`}
          courseId={courseId}
          language={language}
          requestedSessionId={searchParams.get("sessionId")}
          onSessionChange={setAuthoringSession}
          open={isAuthoringDrawerOpen}
          onOpenChange={setAuthoringDrawerOpen}
          onPreviewProposalInCurriculum={handlePreviewProposalInCurriculum}
          onCurriculumPreviewChange={handleCurriculumPreviewChange}
        />
      )}
    </div>
  );
};

export default CourseLessons;
