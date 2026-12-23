import { LESSON_TYPES } from "@repo/shared";

import type { LessonTypes } from "@repo/shared";

// Edit mode mock: "Add lesson" opens an empty lesson of the chosen type on the lesson page. It is
// not saved: the lesson page shows the draft in place of a real lesson while these are in the URL.
export const DRAFT_LESSON_TYPE_PARAM = "draftLesson";
export const DRAFT_LESSON_CHAPTER_PARAM = "draftChapter";

const LESSON_TYPE_VALUES = Object.values(LESSON_TYPES) as string[];

export const isLessonType = (value: string | null): value is LessonTypes =>
  value !== null && LESSON_TYPE_VALUES.includes(value);

/** A lesson page URL (any lesson of the course, for its route) that opens the draft. */
export const getDraftLessonUrl = ({
  courseSlug,
  routeLessonId,
  chapterId,
  type,
}: {
  courseSlug: string;
  routeLessonId: string;
  chapterId: string;
  type: LessonTypes;
}) => {
  const search = new URLSearchParams({
    [DRAFT_LESSON_TYPE_PARAM]: type,
    [DRAFT_LESSON_CHAPTER_PARAM]: chapterId,
  });
  return `/course/${courseSlug}/lesson/${routeLessonId}?${search.toString()}`;
};
