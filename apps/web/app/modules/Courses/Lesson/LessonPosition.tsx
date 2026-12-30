import { useTranslation } from "react-i18next";

import { LessonType } from "~/modules/Admin/EditCourse/EditCourse.types";
import { formatDuration } from "~/modules/Courses/utils/formatDuration";

import { LESSON_KICKER_CLASS_NAME } from "./lessonKicker";
import { getLessonPosition } from "./utils";

import type { GetCourseResponse } from "~/api/generated-api";

export function LessonPosition({
  course,
  lessonId,
}: {
  course: GetCourseResponse["data"];
  lessonId: string;
}) {
  const { t } = useTranslation();
  const lessonPosition = getLessonPosition(course.chapters, lessonId);
  const kickerDurationSeconds =
    lessonPosition?.lesson.type === LessonType.QUIZ
      ? null
      : lessonPosition?.lesson.estimatedDurationSeconds;
  const kickerParts = lessonPosition
    ? [
        t("studentLessonView.lessonKicker.chapter", { number: lessonPosition.chapterNumber }),
        t("studentLessonView.lessonKicker.lessonOf", {
          current: lessonPosition.lessonNumber,
          total: lessonPosition.lessonTotal,
        }),
        ...(kickerDurationSeconds ? [formatDuration(kickerDurationSeconds, t)] : []),
      ]
    : [];

  return (
    lessonPosition && (
      <p data-testid="lesson-kicker" className={LESSON_KICKER_CLASS_NAME}>
        {kickerParts.join(" · ")}
      </p>
    )
  );
}
