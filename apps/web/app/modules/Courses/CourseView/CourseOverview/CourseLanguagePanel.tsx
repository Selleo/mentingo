import { COURSE_ORIGIN_TYPES } from "@repo/shared";

import { useMissingTranslations } from "~/api/queries/admin/useHasMissingTranslations";
import { useAIConfigured } from "~/api/queries/useAIConfigured";
import { CourseLanguageSelector } from "~/modules/Admin/EditCourse/components/CourseLanguageSelector";
import { CourseTranslationProgress } from "~/modules/Admin/EditCourse/components/CourseTranslationProgress";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";

import { COURSE_OVERVIEW_HANDLES } from "../../../../../e2e/data/courses/handles";
import { editableCourseLocales } from "../courseLanguages.utils";
import { useCourseTranslationState } from "../useCourseTranslationState";

import type { SupportedLanguages } from "@repo/shared";

type CourseLanguagePanelProps = {
  language: SupportedLanguages;
  onLanguageChange: (language: SupportedLanguages) => void;
  setOpenGenerateTranslationModal: (open: boolean) => void;
  selectId?: string;
};

/** Course content language switcher for editors, in the course settings card (or on its own for shared courses). */
export function CourseLanguagePanel({
  language,
  onLanguageChange,
  setOpenGenerateTranslationModal,
  selectId,
}: CourseLanguagePanelProps) {
  const { course, isAdminExperience } = useCourseAccessProvider();
  const { data: isAIConfigured } = useAIConfigured();
  const { data: missingTranslationsResponse } = useMissingTranslations(
    course.id,
    language,
    isAdminExperience,
  );
  const { translationJob, isStartingTranslation, isTranslationInProgress } =
    useCourseTranslationState(language);

  if (!isAdminExperience) return null;

  return (
    <div
      data-testid={COURSE_OVERVIEW_HANDLES.LANGUAGE_PANEL}
      className="flex flex-col items-stretch gap-y-mds-8"
    >
      <CourseLanguageSelector
        courseLanguage={language}
        course={{
          id: course.id,
          baseLanguage: course.baseLanguage,
          availableLocales: editableCourseLocales(course),
        }}
        isAIConfigured={isAIConfigured?.enabled ?? false}
        canAddLanguage={course.originType !== COURSE_ORIGIN_TYPES.EXPORTED}
        hasMissingTranslations={
          (missingTranslationsResponse?.data.hasMissingTranslations ?? false) &&
          !isTranslationInProgress
        }
        onChange={onLanguageChange}
        setOpenGenerateTranslationModal={setOpenGenerateTranslationModal}
        className="w-full gap-2"
        selectTriggerClassName="w-full min-w-0"
        selectTriggerId={selectId}
        size="sm"
        infoIconPosition="end"
        tooltipIconClassName="w-5 text-mds-text-muted"
      />
      <CourseTranslationProgress {...translationJob} isStarting={isStartingTranslation} />
    </div>
  );
}
