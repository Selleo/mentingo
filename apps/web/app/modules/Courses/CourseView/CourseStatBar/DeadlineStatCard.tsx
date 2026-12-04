import { Calendar } from "lucide-react";
import { useTranslation } from "react-i18next";

import { CourseDetailsRow } from "./CourseDetailsRow";

type DeadlineStatCardProps = {
  dueDate?: string | null;
  hasDeadline?: boolean;
  isAdminExperience: boolean;
  onOpen: () => void;
};

/** Deadline row of the course details card; admins open the deadline settings from it. */
export default function DeadlineStatCard({
  dueDate,
  hasDeadline,
  isAdminExperience,
  onOpen,
}: DeadlineStatCardProps) {
  const { t } = useTranslation();
  const formattedDueDate = dueDate ? new Date(dueDate).toLocaleDateString() : null;
  const statusLabel = hasDeadline
    ? t("modernCourseView.common.enabled")
    : t("modernCourseView.common.disabled");

  return (
    <CourseDetailsRow
      Icon={Calendar}
      label={t("modernCourseView.stats.deadline")}
      value={formattedDueDate ?? statusLabel}
      onClick={isAdminExperience ? onOpen : undefined}
      isMuted={isAdminExperience && !hasDeadline}
    />
  );
}
