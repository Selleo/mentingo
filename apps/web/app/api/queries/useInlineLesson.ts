import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";

import { ApiClient } from "../api-client";

import type { GetInlineLessonResponse } from "../generated-api";
import type { SupportedLanguages } from "@repo/shared";

export type InlineLesson = GetInlineLessonResponse["data"];

export const isInlineLessonUnavailable = (error: unknown) =>
  isAxiosError(error) &&
  ([403, 404, 409].includes(error.response?.status ?? 0) ||
    error.response?.data?.message === "adminCourseView.toast.languageNotSupported");

export const INLINE_LESSON_QUERY_KEY = "inlineLesson";

export const inlineLessonKey = (routeId: string, language: SupportedLanguages, userId: string) =>
  [INLINE_LESSON_QUERY_KEY, routeId, language, userId] as const;

export const readInlineLesson = async (lessonId: string, language: SupportedLanguages) =>
  (await ApiClient.api.lessonControllerGetInlineLesson(lessonId, { language })).data.data;

export function useInlineLesson(lessonId: string, language: SupportedLanguages, userId: string) {
  return useQuery({
    queryKey: inlineLessonKey(lessonId, language, userId),
    queryFn: () => readInlineLesson(lessonId, language),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
