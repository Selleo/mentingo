import { COURSE_ORIGIN_TYPES } from "@repo/shared";
import { useMutationState } from "@tanstack/react-query";

import { GENERATE_MISSING_TRANSLATIONS_MUTATION_KEY } from "~/api/mutations/admin/useGenerateMissingTranslations";
import {
  isTranslationJobActive,
  useCourseTranslationJob,
} from "~/api/queries/admin/useCourseTranslationJob";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";

import { editableCourseLocales } from "./courseLanguages.utils";

import type { SupportedLanguages } from "@repo/shared";
import type { GenerateTranslationsOptions } from "~/api/mutations/admin/useGenerateMissingTranslations";

/**
 * AI translation of the course into `language`, for editors: the background job (polled while it
 * runs) and whether a translation is being started right now. Any course page component can read
 * it; the job query is shared, so this does not add requests.
 */
export function useCourseTranslationState(language: SupportedLanguages) {
  const { course, isAdminExperience } = useCourseAccessProvider();
  const canTranslateCourse =
    isAdminExperience &&
    course.originType !== COURSE_ORIGIN_TYPES.EXPORTED &&
    language !== course.baseLanguage &&
    editableCourseLocales(course).includes(language);

  const translationJob = useCourseTranslationJob(course.id, language, canTranslateCourse);
  const pendingTranslationRequests = useMutationState({
    filters: { mutationKey: GENERATE_MISSING_TRANSLATIONS_MUTATION_KEY, status: "pending" },
    select: (mutation) => mutation.state.variables as GenerateTranslationsOptions | undefined,
  });
  const isStartingTranslation = pendingTranslationRequests.some(
    (request) => request?.courseId === course.id && request.language === language,
  );

  return {
    translationJob,
    isStartingTranslation,
    isTranslationInProgress:
      isStartingTranslation || isTranslationJobActive(translationJob?.status),
  };
}
