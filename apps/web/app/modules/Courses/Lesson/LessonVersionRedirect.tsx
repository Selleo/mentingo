import { Navigate, useLocation, useParams } from "@remix-run/react";

import { useCourseDraftChanges } from "~/api/queries/admin/useCourseDraftChanges";
import Loader from "~/modules/common/Loader/Loader";

import type { ReactNode } from "react";
import type { GetCourseResponse } from "~/api/generated-api";

// Opening an old link, or switching learning mode, can leave an editor on the
// counterpart of the visible lesson. Only a verified pair can redirect. This
// never grants access to a lesson outside the viewer's actual table of contents.
export function LessonVersionRedirect({
  course,
  fallback,
}: {
  course: GetCourseResponse["data"];
  fallback: ReactNode;
}) {
  const { courseId, lessonId } = useParams();
  const { search, hash } = useLocation();
  const { data, isFetching, isError } = useCourseDraftChanges(course.id);
  if (isFetching) return <Loader />;
  if (isError || !lessonId || !courseId) return fallback;
  const pair = data?.lessons.find(
    ({ draftLessonId, publishedLessonId }) =>
      draftLessonId === lessonId || publishedLessonId === lessonId,
  );
  if (!pair) return fallback;
  const targetId = pair.draftLessonId === lessonId ? pair.publishedLessonId : pair.draftLessonId;
  if (
    !targetId ||
    targetId === lessonId ||
    !course.chapters.some((chapter) => chapter.lessons.some((lesson) => lesson.id === targetId))
  )
    return fallback;
  return (
    <Navigate replace to={{ pathname: `/course/${courseId}/lesson/${targetId}`, search, hash }} />
  );
}
