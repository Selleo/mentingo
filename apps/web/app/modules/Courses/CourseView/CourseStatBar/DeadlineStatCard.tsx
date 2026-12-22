import { Calendar } from "lucide-react";
import { useTranslation } from "react-i18next";

import { CourseDetailsRow } from "./CourseDetailsRow";

type DeadlineStatCardProps = {
  dueDate?: string | null;
  hasDeadline?: boolean;
  isAdminExperience: boolean;
  /** Opens the deadline settings; without it the row is read-only. */
  onOpen?: () => void;
};

/** Deadline row of the course details card; managers may open the deadline settings from it. */
export default function DeadlineStatCard({
  dueDate,
  hasDeadline,
  isAdminExperience,
  onOpen,
}: DeadlineStatCardProps) {
  const { t, i18n } = useTranslation();
  const formattedDueDate = dueDate ? new Date(dueDate).toLocaleDateString(i18n.language) : null;
  const statusLabel = hasDeadline
    ? t("modernCourseView.common.enabled")
    : t("modernCourseView.common.disabled");

  return (
    <CourseDetailsRow
      Icon={Calendar}
      label={t("modernCourseView.stats.deadline")}
      value={formattedDueDate ?? statusLabel}
      onClick={onOpen}
      isMuted={isAdminExperience && !hasDeadline}
    />
  );
}
