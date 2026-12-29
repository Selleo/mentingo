import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "../api-client";

import type { BetaCreateLessonBody, GetBetaCourseByIdResponse } from "../generated-api";
import type { LessonTypes, SupportedLanguages } from "@repo/shared";
import type { Chapter, Lesson } from "~/modules/Admin/EditCourse/EditCourse.types";

export const LESSON_AUTHORING_QUERY_KEY = "lessonAuthoring";

export type LessonAuthoringRequest = {
  courseId: string;
  chapterId: string;
  lessonId?: string;
  type: LessonTypes;
  language: SupportedLanguages;
};

export type LessonAuthoringTarget = LessonAuthoringRequest & {
  chapter: Chapter;
  lesson: Lesson | null;
  baseLanguage: SupportedLanguages;
  writeGuard: NonNullable<BetaCreateLessonBody["writeGuard"]>;
};

export function selectLessonTarget(
  course: GetBetaCourseByIdResponse["data"],
  request: LessonAuthoringRequest,
): LessonAuthoringTarget {
  const chapter = course.chapters.find(({ id }) => id === request.chapterId);
  const lesson = chapter?.lessons?.find(({ id }) => id === request.lessonId);
  if (
    !chapter?.courseVersionId ||
    course.id !== request.courseId ||
    course.isContentReadonly ||
    !course.availableLocales.includes(request.language) ||
    (request.lessonId && (!lesson?.contentRevision || lesson.type !== request.type))
  )
    throw new Error("studentLessonView.inline.versionChanged");

  // This is the same protected, localized read model used by EditCourse. The
  // learner lesson endpoint intentionally omits the answer key and quiz settings.
  return {
    ...request,
    chapter: chapter as Chapter,
    lesson: (lesson as Lesson | undefined) ?? null,
    baseLanguage: course.baseLanguage,
    writeGuard: {
      courseVersionId: chapter.courseVersionId,
      versionMinor: chapter.versionMinor,
      expectedRevision: lesson?.contentRevision,
    },
  };
}

export async function readLessonTarget(request: LessonAuthoringRequest) {
  const { data } = await ApiClient.api.courseControllerGetBetaCourseById({
    id: request.courseId,
    language: request.language,
  });
  return selectLessonTarget(data.data, request);
}

export function useLessonAuthoring(request: LessonAuthoringRequest, userId: string) {
  return useQuery({
    queryKey: [LESSON_AUTHORING_QUERY_KEY, userId, request],
    queryFn: () => readLessonTarget(request),
    gcTime: 0,
    enabled: Boolean(userId),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
