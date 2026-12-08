import { useTranslation } from "react-i18next";

type CourseTranslationProgressProps = {
  status: "queued" | "running" | "completed" | "failed";
  completedFields: number;
  totalFields: number;
};

export function CourseTranslationProgress({
  status,
  completedFields,
  totalFields,
}: CourseTranslationProgressProps) {
  const { t } = useTranslation();
  if (status === "completed") return null;
  if (status === "failed") {
    return <p role="status">{t("adminCourseView.common.translationJobFailed")}</p>;
  }
  return (
    <p role="status" className="text-sm">
      {totalFields > 0
        ? t("adminCourseView.common.translationJobProgress", { completedFields, totalFields })
        : t("adminCourseView.common.translationJobPreparing")}
    </p>
  );
}
