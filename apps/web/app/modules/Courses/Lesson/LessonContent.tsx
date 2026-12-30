import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Info, SquarePen } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useMarkLessonAsCompleted } from "~/api/mutations";
import { useCurrentUser } from "~/api/queries";
import { getCourseQueryKey } from "~/api/queries/useCourse";
import {
  pauseAllLessonAudios,
  resumeLessonAudio,
} from "~/components/RichText/components/AudioPlayer";
import { Button } from "~/components/ui/button";
import { pauseAllLessonVideos, resumeLessonVideo } from "~/components/VideoPlayer/Video";
import { useLessonsSequence } from "~/hooks/useLessonsSequence";
import { LessonType } from "~/modules/Admin/EditCourse/EditCourse.types";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { canEditLessons } from "./canEditLessons";
import { CoursePreviewNotice } from "./CoursePreviewNotice";
import { LessonContentRenderer } from "./LessonContentRenderer";
import { LessonPosition } from "./LessonPosition";
import { LessonVideoProgressStrip } from "./LessonVideoProgressStrip";
import { createLessonVideoProgressStore } from "./LessonVideoProgressStrip.utils";
import { RequiredVideoLeaveGuard } from "./RequiredVideoLeaveGuard";
import { isNextBlocked, isPreviousBlocked } from "./utils";

import type { GetCourseResponse, GetLessonByIdResponse } from "~/api/generated-api";
import type { LessonPreviewUser } from "~/modules/Courses/Lesson/types";

const DraftLesson = lazy(() =>
  import("./LessonDraft").then(({ DraftLesson }) => ({ default: DraftLesson })),
);
const InlineLessonEditor = lazy(() => import("./InlineLessonEditor"));

type LessonContentProps = {
  lesson: GetLessonByIdResponse["data"];
  course: GetCourseResponse["data"];
  previewUser?: LessonPreviewUser;
  hideControls?: boolean;
  showPreviewNotice?: boolean;
  editOnMount?: boolean;
  focusTitleOnMount?: boolean;
  onTitleFocused?: () => void;
  handlePrevious: () => void;
  handleNext: () => void;
  isFirstLesson: boolean;
  isLastLesson: boolean;
  lessonLoading: boolean;
};

export const LessonContent = ({
  lesson,
  course,
  previewUser,
  hideControls = false,
  showPreviewNotice = false,
  editOnMount = false,
  focusTitleOnMount = false,
  onTitleFocused,
  handlePrevious,
  handleNext,
  isFirstLesson,
  lessonLoading,
  isLastLesson,
}: LessonContentProps) => {
  const { t } = useTranslation();
  const { isEffectiveStudentExperience, isPreviewMode, isAdminExperience } =
    useCourseAccessProvider();

  const titleRef = useRef<HTMLHeadingElement>(null);
  const [editingDetails, setEditingDetails] = useState(editOnMount);
  const [isPreviousDisabled, setIsPreviousDisabled] = useState(false);
  const [isNextDisabled, setIsNextDisabled] = useState(false);

  const { language } = useLanguageStore();

  const { data: user } = useCurrentUser();
  const { mutate: markLessonAsCompleted } = useMarkLessonAsCompleted(user?.id || "");
  const { sequenceEnabled } = useLessonsSequence(course.id);
  const videoProgressPersistenceEnabled = Boolean(
    lesson.hasTrackedVideo && isEffectiveStudentExperience && !isPreviewMode,
  );
  const videoCompletionTrackingEnabled = Boolean(lesson.videoCompletionTrackingEnabled);
  const shouldUseCoverageCompletion =
    videoProgressPersistenceEnabled && videoCompletionTrackingEnabled;
  const audioProgressPersistenceEnabled = Boolean(
    lesson.hasTrackedAudio && isEffectiveStudentExperience && !isPreviewMode,
  );
  const shouldUseAudioCoverageCompletion =
    audioProgressPersistenceEnabled && Boolean(lesson.audioCompletionTrackingEnabled);
  const shouldUseMediaCoverageCompletion =
    shouldUseCoverageCompletion || shouldUseAudioCoverageCompletion;
  const videoProgressStore = useMemo(() => createLessonVideoProgressStore(), []);
  const videoCoverageTracking = useMemo(
    () => ({
      enabled: videoProgressPersistenceEnabled,
      showCoverageMarkers: videoProgressPersistenceEnabled && videoCompletionTrackingEnabled,
      lessonId: lesson.id,
      learningStateId: lesson.learningStateId,
      language,
      onVideoActivated: videoProgressStore.getState().markVideoActivated,
      onSnapshotChange: videoProgressStore.getState().publishSnapshot,
    }),
    [
      language,
      lesson.id,
      lesson.learningStateId,
      videoCompletionTrackingEnabled,
      videoProgressPersistenceEnabled,
      videoProgressStore,
    ],
  );

  const audioCoverageTracking = useMemo(
    () => ({
      enabled: audioProgressPersistenceEnabled,
      showCoverageMarkers: shouldUseAudioCoverageCompletion,
      lessonId: lesson.id,
      learningStateId: lesson.learningStateId,
      language,
      onAudioActivated: videoProgressStore.getState().markVideoActivated,
      onSnapshotChange: videoProgressStore.getState().publishSnapshot,
    }),
    [
      audioProgressPersistenceEnabled,
      language,
      lesson.id,
      lesson.learningStateId,
      shouldUseAudioCoverageCompletion,
      videoProgressStore,
    ],
  );

  useEffect(() => {
    if (!focusTitleOnMount) return;

    // In edit mode the title is typed over in place, so focusing it would put a caret in it as if
    // editing had started; there the focus stays where it is.
    if (!isAdminExperience) titleRef.current?.focus();
    onTitleFocused?.();
  }, [focusTitleOnMount, onTitleFocused, isAdminExperience]);

  const pauseAllLessonMedia = useCallback(() => {
    pauseAllLessonVideos();
    pauseAllLessonAudios();
  }, []);

  const resumeLessonMedia = useCallback((resourceEntityId: string | null) => {
    if (!resourceEntityId) return;

    resumeLessonVideo(resourceEntityId);
    resumeLessonAudio(resourceEntityId);
  }, []);

  const currentChapterIndex = course.chapters.findIndex((chapter) =>
    chapter.lessons.some(({ id }) => id === lesson.id),
  );
  const currentLessonIndex = course.chapters[currentChapterIndex]?.lessons.findIndex(
    ({ id }) => id === lesson.id,
  );
  const nextLessonIndex = currentLessonIndex + 1;
  const currentChapter = course.chapters[currentChapterIndex];
  const nextChapter = course.chapters[currentChapterIndex + 1];
  const prevChapter = course.chapters[currentChapterIndex - 1];
  const totalLessons = currentChapter.lessons.length;
  const queryClient = useQueryClient();

  const canAccessLesson = useCallback(
    (courseData: GetCourseResponse["data"], targetLessonId: string) => {
      if (!sequenceEnabled) {
        return true;
      }

      const allLessons =
        courseData.chapters.flatMap((c) => c.lessons?.map((l) => ({ ...l })) ?? []) ?? [];

      const targetIndex = allLessons.findIndex((l) => l.id === targetLessonId);
      if (targetIndex === -1) return true;

      const target = allLessons[targetIndex];
      if (target.status === "completed") return true;

      const priorLessons = allLessons.slice(0, Math.max(targetIndex, 0));
      return priorLessons.every((l) => l.status === "completed");
    },
    [sequenceEnabled],
  );

  useEffect(() => {
    if (isPreviewMode || !isEffectiveStudentExperience) return;

    const nextLessonId =
      currentChapter?.lessons?.[nextLessonIndex]?.id ?? nextChapter?.lessons?.[0]?.id;
    const cannotEnterNextLesson = nextLessonId ? !canAccessLesson(course, nextLessonId) : false;

    setIsNextDisabled(
      isNextBlocked(
        currentLessonIndex,
        totalLessons,
        nextChapter?.isFreemium ?? false,
        course.enrolled ?? false,
        cannotEnterNextLesson,
      ),
    );

    setIsPreviousDisabled(
      isPreviousBlocked(
        currentLessonIndex,
        prevChapter?.isFreemium ?? false,
        course.enrolled ?? false,
      ),
    );

    queryClient.invalidateQueries({ queryKey: getCourseQueryKey(course.id) });
  }, [
    lesson.type,
    lesson.lessonCompleted,
    currentLessonIndex,
    currentChapter.lessons,
    totalLessons,
    nextChapter,
    prevChapter,
    course.enrolled,
    isPreviewMode,
    isEffectiveStudentExperience,
    queryClient,
    course.id,
    nextLessonIndex,
    canAccessLesson,
    course,
  ]);

  useEffect(() => {
    if (isPreviewMode || !isEffectiveStudentExperience) return;

    if (
      (lesson.type === LessonType.CONTENT || lesson.type === LessonType.EMBED) &&
      !lesson.hasVideo &&
      !shouldUseAudioCoverageCompletion &&
      !lesson.lessonCompleted
    ) {
      markLessonAsCompleted({
        lessonId: lesson.id,
        language,
        learningStateId: lesson.learningStateId,
      });
    }

    if (currentLessonIndex === totalLessons - 1) {
      if (course.enrolled && nextChapter?.isFreemium && course.priceInCents !== 0) {
        setIsNextDisabled(true);
      }
      if (currentLessonIndex === 0) {
        if (!prevChapter?.isFreemium) {
          setIsPreviousDisabled(true);
        }
      }
    }
  }, [
    nextChapter?.isFreemium,
    prevChapter?.isFreemium,
    totalLessons,
    currentLessonIndex,
    currentChapterIndex,
    course,
    isLastLesson,
    isPreviewMode,
    isEffectiveStudentExperience,
    lesson.id,
    lesson.learningStateId,
    lesson.type,
    markLessonAsCompleted,
    language,
    lesson.hasVideo,
    lesson.lessonCompleted,
    shouldUseAudioCoverageCompletion,
  ]);

  const handleVideoEnded = useCallback(
    (index: number | null) => {
      if (
        isPreviewMode ||
        !isEffectiveStudentExperience ||
        lesson.type !== LessonType.CONTENT ||
        lesson.lessonCompleted
      ) {
        return;
      }

      if (shouldUseMediaCoverageCompletion) return;

      const videosCount = lesson.videos?.length ?? 0;
      if (videosCount === 0) return;

      const endedIndex = index ?? (videosCount === 1 ? 0 : null);
      if (endedIndex !== videosCount - 1) return;

      markLessonAsCompleted({
        lessonId: lesson.id,
        language,
        learningStateId: lesson.learningStateId,
      });
    },
    [
      isEffectiveStudentExperience,
      isPreviewMode,
      language,
      lesson.id,
      lesson.learningStateId,
      lesson.lessonCompleted,
      lesson.type,
      lesson.videos,
      markLessonAsCompleted,
      shouldUseMediaCoverageCompletion,
    ],
  );

  // Says how a text lesson gets completed; nothing is shown once it already is.
  const showCompletionNote =
    lesson.type === LessonType.CONTENT &&
    isEffectiveStudentExperience &&
    !isPreviewMode &&
    !lesson.lessonCompleted;
  const completionNote = showCompletionNote
    ? match({ mediaCoverage: shouldUseMediaCoverageCompletion, hasVideo: Boolean(lesson.hasVideo) })
        .with({ mediaCoverage: true }, () => t("studentLessonView.completionNote.media"))
        .with({ hasVideo: true }, () => t("studentLessonView.completionNote.video"))
        .otherwise(() => t("studentLessonView.completionNote.auto"))
    : null;

  // In a quiz the next lesson button stays secondary (outline) until the quiz is passed.
  const isUnpassedQuiz =
    lesson.type === LessonType.QUIZ && !(lesson.isQuizPassed ?? lesson.lessonCompleted);

  const chapterId = course.chapters.find(({ lessons }) =>
    lessons.some(({ id }) => lesson.id === id),
  )?.id;
  const author =
    canEditLessons(course, isAdminExperience) && !hideControls && !previewUser && user?.id;
  const inline = author && lesson.type === LessonType.CONTENT;
  const showForm = author && !inline && (lesson.type === LessonType.QUIZ || editingDetails);
  const kicker = <LessonPosition course={course} lessonId={lesson.id} />;
  const title = (
    <h1
      ref={titleRef}
      tabIndex={-1}
      data-testid={LEARNING_HANDLES.LESSON_TITLE}
      className="min-w-0 break-words font-mds-display text-mds-h2 font-semibold leading-tight text-mds-text"
    >
      {lesson.title}
    </h1>
  );
  const renderer = (
    <LessonContentRenderer
      lesson={lesson}
      user={user}
      previewUser={previewUser}
      hideControls={hideControls}
      lessonLoading={lessonLoading}
      onVideoEnded={handleVideoEnded}
      videoCoverageTracking={videoCoverageTracking}
      audioCoverageTracking={audioCoverageTracking}
    />
  );

  return (
    <article className="flex w-full min-w-0 max-w-[820px] flex-col gap-mds-16">
      {!inline && !showForm && (
        <div className="flex min-w-0 flex-col gap-mds-8">
          {kicker}
          {author ? (
            <div className="group relative flex min-w-0 items-center gap-mds-8">
              {title}
              <button
                type="button"
                className="absolute -inset-x-mds-8 -inset-y-mds-4 flex items-center justify-end rounded-mds-field-sm border border-dashed border-transparent px-mds-8 text-mds-text-muted hover:border-primary-300 focus-visible:border-primary-300"
                aria-label={t("courseChapterView.other.editLesson", { title: lesson.title })}
                data-testid={LEARNING_HANDLES.INLINE_LESSON_EDIT}
                onClick={() => setEditingDetails(true)}
              >
                <SquarePen
                  aria-hidden
                  className="size-4 shrink-0 text-primary-700 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                />
              </button>
            </div>
          ) : (
            title
          )}
        </div>
      )}

      {showPreviewNotice && <CoursePreviewNotice lessonType={lesson.type} />}

      <LessonVideoProgressStrip
        lessonId={lesson.id}
        description={lesson.description}
        enabled={shouldUseCoverageCompletion}
        audioEnabled={shouldUseAudioCoverageCompletion}
        showRequirementWarning={!lesson.lessonCompleted}
        store={videoProgressStore}
      />

      {showForm && chapterId && (
        <Suspense fallback={<p role="status">{t("studentLessonView.inline.loading")}</p>}>
          <DraftLesson
            key={`${lesson.id}:${language}:${author}`}
            type={lesson.type}
            course={course}
            lessonId={lesson.id}
            chapterId={chapterId}
            kicker={kicker}
            onClose={() => setEditingDetails(false)}
          />
        </Suspense>
      )}
      {inline && author && (
        <Suspense fallback={<p role="status">{t("studentLessonView.inline.loading")}</p>}>
          <InlineLessonEditor
            key={`${lesson.id}:${language}:${author}`}
            routeId={lesson.id}
            language={language}
            userId={author}
            kicker={kicker}
            fallback={
              <>
                {kicker}
                {title}
                {renderer}
              </>
            }
          />
        </Suspense>
      )}
      {!inline && !showForm && (
        <>
          <RequiredVideoLeaveGuard
            courseId={course.id}
            userId={user?.id ?? ""}
            lessonCompleted={Boolean(lesson.lessonCompleted)}
            enabled={shouldUseMediaCoverageCompletion}
            store={videoProgressStore}
            onPause={pauseAllLessonMedia}
            onContinueWatching={resumeLessonMedia}
          />

          {renderer}
        </>
      )}

      {completionNote && (
        <p
          data-testid="lesson-completion-note"
          className="flex items-start gap-mds-8 rounded-mds-field bg-mds-bg-subtle px-mds-16 py-mds-12 text-mds-body-sm text-mds-text"
        >
          <Info className="mt-mds-4 size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{completionNote}</span>
        </p>
      )}

      {!hideControls && (
        <nav
          aria-label={t("studentLessonView.navigation.label")}
          className="flex flex-col gap-mds-16 border-t border-mds-border pt-mds-24 md:flex-row md:justify-between"
        >
          {!isFirstLesson && (
            <Button
              variant="secondary"
              className="h-auto min-h-mds-40 w-full gap-mds-8 whitespace-normal py-mds-8 md:w-auto"
              disabled={isPreviousDisabled}
              onClick={handlePrevious}
            >
              <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
              {t("studentLessonView.navigation.previousLesson")}
            </Button>
          )}
          <Button
            data-testid={LEARNING_HANDLES.NEXT_LESSON_BUTTON}
            variant={isUnpassedQuiz ? "outline" : "default"}
            className="h-auto min-h-mds-40 w-full gap-mds-8 whitespace-normal py-mds-8 md:ml-auto md:w-auto"
            disabled={isNextDisabled}
            onClick={handleNext}
          >
            {isLastLesson && !author
              ? t("studentLessonView.error.goBackToCourse")
              : t("studentLessonView.navigation.nextLesson")}
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Button>
        </nav>
      )}
    </article>
  );
};
