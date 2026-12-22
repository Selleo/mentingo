import { COURSE_ORIGIN_TYPES, type SupportedLanguages } from "@repo/shared";
import { Info, Target } from "lucide-react";
import { useTranslation } from "react-i18next";

import { formatHtmlString } from "~/lib/formatters/formatHtmlString";

import { COURSE_OVERVIEW_HANDLES } from "../../../../../e2e/data/courses/handles";
import { useCourseAccessProvider } from "../../context/CourseAccessProvider";

import { CourseAboutCard } from "./CourseAboutCard";
import { CourseAboutDescription } from "./CourseAboutDescription";
import { CourseAboutLearningOutcomes } from "./CourseAboutLearningOutcomes";

type CourseAboutTabProps = {
  idOrSlug: string;
  language: SupportedLanguages;
};

// The "O kursie" tab: what the course is about and what learners take away from it, as white
// cards on the page background. Course editors change both right here.
export function CourseAboutTab({ idOrSlug, language }: CourseAboutTabProps) {
  const { t } = useTranslation();
  const { course, isAdminExperience } = useCourseAccessProvider();
  const canEdit = isAdminExperience && course.originType !== COURSE_ORIGIN_TYPES.EXPORTED;

  const learningOutcomes = course.learningOutcomes ?? [];
  const hasDescription = Boolean(formatHtmlString(course.description ?? ""));
  const showDescription = canEdit || hasDescription;
  const showLearningOutcomes = canEdit || learningOutcomes.length > 0;

  return (
    <div data-testid={COURSE_OVERVIEW_HANDLES.ABOUT_PANEL} className="flex flex-col gap-mds-16">
      {showDescription && (
        <CourseAboutCard Icon={Info} title={t("modernCourseView.about.descriptionTitle")}>
          <CourseAboutDescription canEdit={canEdit} idOrSlug={idOrSlug} language={language} />
        </CourseAboutCard>
      )}

      {showLearningOutcomes && (
        <CourseAboutLearningOutcomes
          canEdit={canEdit}
          courseOutcomes={learningOutcomes}
          idOrSlug={idOrSlug}
          language={language}
          Icon={Target}
          title={t("modernCourseView.about.learningOutcomesTitle")}
        />
      )}

      {!showDescription && !showLearningOutcomes && (
        <CourseAboutCard Icon={Info} title={t("modernCourseView.about.descriptionTitle")}>
          <p className="body-base text-mds-text-muted">{t("modernCourseView.about.empty")}</p>
        </CourseAboutCard>
      )}
    </div>
  );
}
