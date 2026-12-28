import { LESSON_TYPES } from "@repo/shared";

import type { LessonTypes } from "@repo/shared";

// Separate route so an empty chapter needs no existing lesson and opening a draft never
// fetches a learner attempt or writes a placeholder lesson.
export const NEW_LESSON_ROUTE = "new";
export const DRAFT_LESSON_TYPE_PARAM = "draftLesson";
export const DRAFT_LESSON_CHAPTER_PARAM = "draftChapter";

const LESSON_TYPE_VALUES = Object.values(LESSON_TYPES) as string[];

export const isLessonType = (value: string | null): value is LessonTypes =>
  value !== null && LESSON_TYPE_VALUES.includes(value);

export const getDraftLessonUrl = ({
  courseSlug,
  chapterId,
  type,
}: {
  courseSlug: string;
  chapterId: string;
  type: LessonTypes;
}) => {
  const search = new URLSearchParams({
    [DRAFT_LESSON_TYPE_PARAM]: type,
    [DRAFT_LESSON_CHAPTER_PARAM]: chapterId,
  });
  return `/course/${courseSlug}/lesson/${NEW_LESSON_ROUTE}?${search.toString()}`;
};
