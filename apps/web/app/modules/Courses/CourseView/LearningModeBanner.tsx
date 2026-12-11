import { GraduationCap, LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useToggleCourseStudentMode } from "~/api/mutations/useToggleCourseStudentMode";
import { Button } from "~/components/ui/button";

import { useCourseAccessProvider } from "../context/CourseAccessProvider";

/** Bar above the course hero telling an editor they are viewing the course in learning mode. */
export function LearningModeBanner() {
  const { t } = useTranslation();
  const { course, isCourseStudentModeActive } = useCourseAccessProvider();
  const { mutate: toggleLearningMode, isPending: isTogglingLearningMode } =
    useToggleCourseStudentMode(course.id);

  const handleExitLearningMode = () => toggleLearningMode({ enabled: false });

  if (!isCourseStudentModeActive) {
    return null;
  }

  return (
    <div className="flex flex-col items-start justify-between gap-mds-12 rounded-mds-card border border-dashed border-primary-300 bg-primary-100 px-mds-24 py-mds-16 md:flex-row md:items-center">
      <div className="flex min-w-0 items-start gap-mds-12">
        <GraduationCap aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-600" />
        <div className="min-w-0">
          <p className="font-mds-display text-base font-semibold text-mds-text">
            {t("modernCourseView.learningMode.title")}
          </p>
          <p className="text-sm text-mds-text-muted">
            {t("modernCourseView.learningMode.description")}
          </p>
        </div>
      </div>
      <Button
        variant="outline"
        className="flex shrink-0 items-center gap-2"
        onClick={handleExitLearningMode}
        disabled={isTogglingLearningMode}
      >
        <LogOut aria-hidden className="size-4" />
        {t("modernCourseView.learningMode.exit")}
      </Button>
    </div>
  );
}
