import { COURSE_ORIGIN_TYPES } from "@repo/shared";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { LessonType } from "~/modules/Admin/EditCourse/EditCourse.types";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";

import { LESSON_EDIT_MODE_HANDLES } from "../../../../../e2e/data/learning/handles";

import { InlineLessonEditor } from "./InlineLessonEditor";
import { LessonChapterHeader } from "./LessonChapterHeader";

import type { ReactNode } from "react";
import type { GetCourseResponse, GetLessonByIdResponse } from "~/api/generated-api";

type LessonMainPanelProps = {
  course: GetCourseResponse["data"];
  lesson: GetLessonByIdResponse["data"];
  chapterNumber?: number;
  chapterTitle?: string;
  /** The learner view of the lesson, shown outside edit mode. */
  children: ReactNode;
};

/**
 * Chapter header plus lesson body. People who can edit the course (outside learning mode) can
 * switch a content lesson into inline edit mode from the header.
 */
export function LessonMainPanel({
  course,
  lesson,
  chapterNumber,
  chapterTitle,
  children,
}: LessonMainPanelProps) {
  const { t } = useTranslation();
  const { isAdminExperience } = useCourseAccessProvider();
  const [isEditing, setIsEditing] = useState(false);

  const canEditInline =
    isAdminExperience &&
    lesson.type === LessonType.CONTENT &&
    course.originType !== COURSE_ORIGIN_TYPES.EXPORTED;

  if (isEditing && canEditInline) {
    return (
      <InlineLessonEditor
        course={course}
        lesson={lesson}
        chapterNumber={chapterNumber}
        chapterTitle={chapterTitle}
        onExit={() => setIsEditing(false)}
      />
    );
  }

  return (
    <>
      <LessonChapterHeader
        chapterNumber={chapterNumber}
        chapterTitle={chapterTitle}
        actions={
          canEditInline && (
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              data-testid={LESSON_EDIT_MODE_HANDLES.EDIT_CONTENT_BUTTON}
              onClick={() => setIsEditing(true)}
            >
              <Pencil className="size-4" aria-hidden />
              {t("studentLessonView.editMode.editContent")}
            </Button>
          )
        }
      />
      {children}
    </>
  );
}
