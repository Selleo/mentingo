import { useNavigate } from "@remix-run/react";
import { COURSE_ORIGIN_TYPES, LESSON_TYPES } from "@repo/shared";
import { CircleAlert, Edit2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useMissingTranslations } from "~/api/queries/admin/useHasMissingTranslations";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";

import { useCourseAccessProvider } from "../context/CourseAccessProvider";
import { canEditLessons } from "../Lesson/canEditLessons";
import { getDraftLessonUrl } from "../Lesson/draftLessonUrl";

import { useCourseTranslationState } from "./useCourseTranslationState";

import type { SupportedLanguages } from "@repo/shared";

type EditContentActionProps = {
  language: SupportedLanguages;
};

/** "Edit content" button opening the course editor, with a missing-translation warning. */
export function EditContentAction({ language }: EditContentActionProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { course, isAdminExperience } = useCourseAccessProvider();
  const { data: missingTranslationsResponse } = useMissingTranslations(
    course.id,
    language,
    isAdminExperience,
  );

  const canEditContent = isAdminExperience && course.originType !== COURSE_ORIGIN_TYPES.EXPORTED;
  const { isTranslationInProgress } = useCourseTranslationState(language);
  // A running AI translation is filling the gaps, so the warning would only be noise meanwhile.
  const hasMissingTranslations =
    (missingTranslationsResponse?.data.hasMissingTranslations ?? false) && !isTranslationInProgress;

  if (!canEditContent) return null;

  const openEditor = () => {
    const firstChapter = course.chapters[0];
    if (!firstChapter || !canEditLessons(course, isAdminExperience)) {
      navigate(`/admin/beta-courses/${course.id}`);
      return;
    }
    const firstLesson = course.chapters.find(({ lessons }) => lessons.length)?.lessons[0];
    if (firstLesson) {
      navigate(`/course/${course.slug}/lesson/${firstLesson.id}`, { state: { editLesson: true } });
      return;
    }
    navigate(
      getDraftLessonUrl({
        courseSlug: course.slug,
        chapterId: firstChapter.id,
        type: LESSON_TYPES.CONTENT,
      }),
      { state: { chapterId: firstChapter.id } },
    );
  };

  return (
    <div className="flex shrink-0 items-center gap-2">
      {hasMissingTranslations && (
        <TooltipProvider delayDuration={0}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 text-warning-800 hover:bg-white hover:text-warning-800"
                aria-label={t("modernCourseView.contents.missingTranslationsTitle")}
              >
                <CircleAlert className="size-5" aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={8} className="w-96 max-w-[calc(100vw-2rem)] p-4">
              <p className="text-sm font-semibold">
                {t("modernCourseView.contents.missingTranslationsTitle")}
              </p>
              <p className="mt-2 text-sm leading-5">
                {t("modernCourseView.contents.missingTranslationsDescription")}
              </p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}

      <Button variant="primary" size="sm" onClick={openEditor} className="flex items-center gap-2">
        <Edit2 aria-hidden className="size-4" />
        {t("modernCourseView.contents.edit")}
      </Button>
    </div>
  );
}
