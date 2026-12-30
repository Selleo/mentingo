import { Link } from "@remix-run/react";
import { stripHtmlTags } from "@repo/shared";
import { BookOpen, Play } from "lucide-react";
import { useTranslation } from "react-i18next";

import DefaultPhotoCourse from "~/assets/svgs/default-photo-course.svg";
import { StatusBadge } from "~/components/ui/status-badge";

import { LEARNING_PATH_TRAIL_HANDLES } from "../../../../e2e/data/learning-paths/handles";

import type { LearningPathCoursePreview } from "./learningPaths.types";

type LearningPathCoursePreviewCardProps = {
  course: LearningPathCoursePreview;
  title: string;
  stateLabel?: string;
  isOpenable: boolean;
};

export function LearningPathCoursePreviewCard({
  course,
  title,
  stateLabel,
  isOpenable,
}: LearningPathCoursePreviewCardProps) {
  const { t } = useTranslation();
  const description = course.description ? stripHtmlTags(course.description) : undefined;

  return (
    <div
      className="overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface shadow-xl"
      data-testid={LEARNING_PATH_TRAIL_HANDLES.COURSE_PREVIEW}
    >
      <img
        src={course.thumbnailUrl || DefaultPhotoCourse}
        alt=""
        className="aspect-video w-full bg-mds-bg-subtle object-cover"
        onError={(event) => {
          event.currentTarget.src = DefaultPhotoCourse;
        }}
      />
      <div className="flex flex-col gap-mds-12 p-mds-16">
        <h3 className="line-clamp-2 text-sm font-semibold leading-tight text-mds-text">{title}</h3>

        {!!course.courseChapterCount && (
          <p className="flex items-center gap-mds-4 text-xs text-mds-text-secondary">
            <BookOpen className="size-3.5" aria-hidden />
            {t("adminLearningPathsView.courses.chapter", { count: course.courseChapterCount })}
          </p>
        )}

        {description && <p className="line-clamp-2 text-xs text-mds-text-muted">{description}</p>}

        <div className="flex items-center justify-between gap-mds-12">
          {stateLabel && <StatusBadge variant="neutral">{stateLabel}</StatusBadge>}
          {isOpenable && (
            <Link
              to={`/course/${course.courseId}`}
              aria-label={title}
              data-testid={LEARNING_PATH_TRAIL_HANDLES.COURSE_PREVIEW_OPEN_LINK}
              className="ml-auto flex size-9 items-center justify-center rounded-full bg-primary-700 text-white transition-colors hover:bg-primary-800"
            >
              <Play className="size-4" fill="currentColor" aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
