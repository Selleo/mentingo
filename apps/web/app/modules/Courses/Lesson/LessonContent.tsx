import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useMarkLessonAsCompleted } from "~/api/mutations";
import { useCurrentUser } from "~/api/queries";
import { getCourseQueryKey } from "~/api/queries/useCourse";
import { Icon } from "~/components/Icon";
import {
  pauseAllLessonAudios,
  resumeLessonAudio,
} from "~/components/RichText/components/AudioPlayer";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { pauseAllLessonVideos, resumeLessonVideo } from "~/components/VideoPlayer/Video";
import { useLessonsSequence } from "~/hooks/useLessonsSequence";
import { LessonType } from "~/modules/Admin/EditCourse/EditCourse.types";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { CoursePreviewNotice } from "./CoursePreviewNotice";
import { LessonContentRenderer } from "./LessonContentRenderer";
import { LessonVideoProgressStrip } from "./LessonVideoProgressStrip";
import { createLessonVideoProgressStore } from "./LessonVideoProgressStrip.utils";
import { RequiredVideoLeaveGuard } from "./RequiredVideoLeaveGuard";
import { isNextBlocked, isPreviousBlocked } from "./utils";

import type { GetCourseResponse, GetLessonByIdResponse } from "~/api/generated-api";
import type { LessonPreviewUser } from "~/modules/Courses/Lesson/types";

type LessonContentProps = {
  lesson: GetLessonByIdResponse["data"];
  course: GetCourseResponse["data"];
  previewUser?: LessonPreviewUser;
  hideControls?: boolean;
  showPreviewNotice?: boolean;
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
  focusTitleOnMount = false,
  onTitleFocused,
  handlePrevious,
  handleNext,
  isFirstLesson,
  lessonLoading,
  isLastLesson,
}: LessonContentProps) => {
  const { t } = useTranslation();
  const { isEffectiveStudentExperience, isPreviewMode } = useCourseAccessProvider();

  const titleRef = useRef<HTMLHeadingElement>(null);
  // Refetches re-run the auto-completion effect before `lessonCompleted` updates; request it once.
  const autoCompletionRequestKeyRef = useRef<string | null>(null);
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

    titleRef.current?.focus();
    onTitleFocused?.();
  }, [focusTitleOnMount, onTitleFocused]);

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
      const autoCompletionRequestKey = `${lesson.id}:${lesson.learningStateId ?? ""}`;

      if (autoCompletionRequestKeyRef.current !== autoCompletionRequestKey) {
        autoCompletionRequestKeyRef.current = autoCompletionRequestKey;
        markLessonAsCompleted({
          lessonId: lesson.id,
          language,
          learningStateId: lesson.learningStateId,
        });
      }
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

  return (
    <div className="flex w-full min-w-0 flex-col items-center h-auto py-6 sm:py-10">
      <div className="flex w-full min-w-0 flex-col px-6 sm:px-10 max-w-full 3xl:max-w-[1024px] 3xl:px-8 h-auto">
        <div className="flex w-full flex-col pb-6">
          <div className="flex w-full min-w-0 flex-col gap-y-4 overflow-x-hidden">
            <h1
              ref={titleRef}
              tabIndex={-1}
              data-testid={LEARNING_HANDLES.LESSON_TITLE}
              className="h4 text-neutral-950 break-words min-w-0 focus:outline-none"
            >
              {lesson.title}
            </h1>
          </div>
          {!hideControls && (
            <div className="mt-4 flex flex-col gap-2 sm:ml-8 sm:mt-0 sm:items-end">
              <TooltipProvider>
                <div className="flex flex-row gap-x-4">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        className="w-full gap-x-1 sm:w-auto disabled:opacity-0"
                        disabled={isPreviousDisabled || isFirstLesson}
                        onClick={handlePrevious}
                        aria-label={t("studentLessonView.navigation.previousLesson")}
                      >
                        <Icon
                          name="ArrowRight"
                          className="h-auto w-4 rotate-180"
                          aria-hidden="true"
                        />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {t("studentLessonView.navigation.previousLesson")}
                    </TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        data-testid={LEARNING_HANDLES.NEXT_LESSON_BUTTON}
                        variant="outline"
                        disabled={isNextDisabled}
                        className="w-full gap-x-1 sm:w-auto disabled:opacity-0"
                        onClick={handleNext}
                        aria-label={t("studentLessonView.navigation.nextLesson")}
                      >
                        <Icon name="ArrowRight" className="h-auto w-4" aria-hidden="true" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t("studentLessonView.navigation.nextLesson")}</TooltipContent>
                  </Tooltip>
                </div>
              </TooltipProvider>
            </div>
          )}
        </div>

        {showPreviewNotice && <CoursePreviewNotice lessonType={lesson.type} />}

        <LessonVideoProgressStrip
          lessonId={lesson.id}
          description={lesson.description}
          enabled={shouldUseCoverageCompletion}
          audioEnabled={shouldUseAudioCoverageCompletion}
          showRequirementWarning={!lesson.lessonCompleted}
          store={videoProgressStore}
        />

        <RequiredVideoLeaveGuard
          courseId={course.id}
          userId={user?.id ?? ""}
          lessonCompleted={Boolean(lesson.lessonCompleted)}
          enabled={shouldUseMediaCoverageCompletion}
          store={videoProgressStore}
          onPause={pauseAllLessonMedia}
          onContinueWatching={resumeLessonMedia}
        />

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
      </div>
    </div>
  );
};
