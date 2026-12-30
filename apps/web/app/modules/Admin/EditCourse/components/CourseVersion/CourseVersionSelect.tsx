import { useNavigate } from "@remix-run/react";
import { useTranslation } from "react-i18next";
import { match, P } from "ts-pattern";

import { useCourseVersionHistory } from "~/api/queries/admin/useCourseVersionHistory";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { formatCourseVersion } from "~/utils/formatCourseVersion";

import { COURSE_VERSION_HANDLES } from "../../../../../../e2e/data/courses/handles";

const EDITING_VALUE = "editing";

type CourseVersionSelectProps = {
  courseId: string;
  viewedCourseVersionId?: string;
  hasDraft: boolean;
};

/** Switches the editor between the editable course and a read-only published version. */
export const CourseVersionSelect = ({
  courseId,
  viewedCourseVersionId,
  hasDraft,
}: CourseVersionSelectProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: history } = useCourseVersionHistory(courseId);

  const handleChange = (value: string) =>
    navigate(
      match(value)
        .with(EDITING_VALUE, () => `/admin/beta-courses/${courseId}`)
        .otherwise((versionId) => `/admin/beta-courses/${courseId}?version=${versionId}`),
    );

  const editingLabel = match(hasDraft)
    .with(true, () => t("courseVersion.versionSelect.editingDraft"))
    .with(false, () => t("courseVersion.versionSelect.editing"))
    .exhaustive();

  return (
    <Select
      value={match(viewedCourseVersionId)
        .with(P.string, (versionId) => versionId)
        .otherwise(() => EDITING_VALUE)}
      onValueChange={handleChange}
    >
      <SelectTrigger
        data-testid={COURSE_VERSION_HANDLES.VERSION_SELECT}
        size="sm"
        className="w-auto min-w-48"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem
          data-testid={COURSE_VERSION_HANDLES.versionSelectOption(EDITING_VALUE)}
          value={EDITING_VALUE}
        >
          {editingLabel}
        </SelectItem>
        {history?.versions.map((version) => (
          <SelectItem
            key={version.id}
            data-testid={COURSE_VERSION_HANDLES.versionSelectOption(version.id)}
            value={version.id}
          >
            {t("courseVersion.versionHistory.version", { version: formatCourseVersion(version) })}
            {version.isCurrent && ` · ${t("courseVersion.versionHistory.current")}`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
