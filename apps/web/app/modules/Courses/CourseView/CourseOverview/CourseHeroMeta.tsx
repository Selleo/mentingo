import { Clock, Play } from "lucide-react";
import { useTranslation } from "react-i18next";

import { formatWithPlural } from "~/lib/utils";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";
import { formatDuration, sumChapterDisplayDurations } from "~/modules/Courses/utils/formatDuration";

import { COURSE_OVERVIEW_HANDLES } from "../../../../../e2e/data/courses/handles";

/** Course length and content counts under the course title in the hero. */
export function CourseHeroMeta() {
  const { t } = useTranslation();
  const { course } = useCourseAccessProvider();

  const durationSeconds = sumChapterDisplayDurations(
    course.chapters.map((chapter) => chapter.estimatedDurationSeconds),
  );
  const lessonCount = course.chapters.reduce(
    (total, chapter) => total + (chapter.lessonCount ?? 0),
    0,
  );
  const quizCount = course.chapters.reduce((total, chapter) => total + (chapter.quizCount ?? 0), 0);
  const contentSummary = [
    formatWithPlural(
      lessonCount,
      t("courseChapterView.other.lesson"),
      t("courseChapterView.other.lessons"),
    ),
    formatWithPlural(
      quizCount,
      t("courseChapterView.other.quiz"),
      t("courseChapterView.other.quizzes"),
    ),
  ]
    .filter(Boolean)
    .join(" · ");

  if (durationSeconds <= 0 && !contentSummary) return null;

  return (
    <div
      data-testid={COURSE_OVERVIEW_HANDLES.HERO_META}
      className="my-mds-8 flex flex-wrap items-center gap-x-mds-24 gap-y-mds-8 text-sm text-white"
    >
      {/* No estimate yet (e.g. lessons without durations): show nothing rather than "0 min". */}
      {durationSeconds > 0 && (
        <span className="flex items-center gap-x-mds-8">
          <Clock aria-hidden className="size-4 shrink-0 text-primary-200" />
          {formatDuration(durationSeconds, t)}
        </span>
      )}
      {contentSummary && (
        <span className="flex items-center gap-x-mds-8">
          <Play aria-hidden className="size-4 shrink-0 text-primary-200" />
          {contentSummary}
        </span>
      )}
    </div>
  );
}
