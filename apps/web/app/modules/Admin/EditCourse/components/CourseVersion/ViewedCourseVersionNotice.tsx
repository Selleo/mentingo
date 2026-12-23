import { Link } from "@remix-run/react";
import { useTranslation } from "react-i18next";

import { useCourseVersionHistory } from "~/api/queries/admin/useCourseVersionHistory";
import { useCourseVersionOverview } from "~/api/queries/admin/useCourseVersionOverview";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";

import { COURSE_VERSION_HANDLES } from "../../../../../../e2e/data/courses/handles";

import { CourseVersionSelect } from "./CourseVersionSelect";

type ViewedCourseVersionNoticeProps = {
  courseId: string;
  courseVersionId: string;
};

/** Tells the editor they are looking at a published version read-only, with a way back. */
export const ViewedCourseVersionNotice = ({
  courseId,
  courseVersionId,
}: ViewedCourseVersionNoticeProps) => {
  const { t } = useTranslation();
  const { data: history } = useCourseVersionHistory(courseId);
  const { data: overview } = useCourseVersionOverview(courseId);
  const hasDraft = Boolean(overview?.draft);
  const viewedVersion = history?.versions.find(({ id }) => id === courseVersionId);

  return (
    <div
      data-testid={COURSE_VERSION_HANDLES.VIEWED_VERSION_NOTICE}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2">
        <CourseVersionSelect
          courseId={courseId}
          viewedCourseVersionId={courseVersionId}
          hasDraft={hasDraft}
        />
        {viewedVersion?.isCurrent && (
          <Badge variant="outline">{t("courseVersion.versionHistory.current")}</Badge>
        )}
        <Badge variant="outline">{t("courseVersion.versionViewer.readOnly")}</Badge>
      </div>
      <Button asChild variant="outline">
        <Link
          data-testid={COURSE_VERSION_HANDLES.BACK_TO_EDITING_BUTTON}
          to={`/admin/beta-courses/${courseId}`}
        >
          {t("courseVersion.versionViewer.backToEditing")}
        </Link>
      </Button>
    </div>
  );
};
