import { useMemo } from "react";

import { useLessonsSequence } from "~/hooks/useLessonsSequence";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";

import { getChaptersWithAccess } from "../../utils";
import { CourseChapter } from "../CourseChapter";

export function ChapterListOverview() {
  const { course, isPreviewMode } = useCourseAccessProvider();

  const { sequenceEnabled } = useLessonsSequence(course?.id);
  const shouldEnforceSequence = sequenceEnabled && !isPreviewMode;

  const chapters = useMemo(
    () => getChaptersWithAccess(course?.chapters || [], shouldEnforceSequence),
    [course?.chapters, shouldEnforceSequence],
  );

  return (
    <div className="flex flex-col divide-y divide-mds-border">
      {chapters.map((chapter) => {
        if (!chapter) return null;
        return <CourseChapter key={chapter.id} chapter={chapter} />;
      })}
    </div>
  );
}
