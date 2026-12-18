import { COURSE_QUERY_KEY } from "../queries/admin/useBetaCourse";
import { queryClient } from "../queryClient";

import type { GetBetaCourseByIdResponse } from "../generated-api";
import type { Query } from "@tanstack/react-query";

type EditableCourse = GetBetaCourseByIdResponse["data"];
export type CachedCourses = [readonly unknown[], GetBetaCourseByIdResponse | undefined][];

const moveToDisplayOrder = <TItem extends { id: string }>(
  items: TItem[],
  itemId: string,
  displayOrder: number,
) => {
  const movedItem = items.find(({ id }) => id === itemId);
  if (!movedItem) return items;

  const remainingItems = items.filter(({ id }) => id !== itemId);
  remainingItems.splice(displayOrder - 1, 0, movedItem);

  return remainingItems.map((item, index) => ({ ...item, displayOrder: index + 1 }));
};

type OrderedItem = { id: string; displayOrder?: number | null };
type OrderedCourse = { chapters: (OrderedItem & { lessons?: OrderedItem[] })[] };

export const withLessonMoved = <TCourse extends OrderedCourse>(
  course: TCourse,
  lessonId: string,
  displayOrder: number,
): TCourse => ({
  ...course,
  chapters: course.chapters.map((chapter) =>
    chapter.lessons?.some(({ id }) => id === lessonId)
      ? { ...chapter, lessons: moveToDisplayOrder(chapter.lessons, lessonId, displayOrder) }
      : chapter,
  ),
});

export const withChapterMoved = <TCourse extends OrderedCourse>(
  course: TCourse,
  chapterId: string,
  displayOrder: number,
): TCourse => ({
  ...course,
  chapters: moveToDisplayOrder(course.chapters, chapterId, displayOrder),
});

/** The editable course in every language; earlier versions are read only and never reordered. */
const editableCourseQueries = (courseId: string) => ({
  queryKey: [COURSE_QUERY_KEY, { id: courseId }],
  predicate: ({ queryKey: [, params] }: Query) =>
    !(params && typeof params === "object" && "courseVersionId" in params),
});

/**
 * Shows a new order in every cached copy of the editable course, synchronously so a dropped item
 * stays where it was dropped. Returns what was cached before, to put back if the save fails.
 */
export const reorderCachedCourse = (
  courseId: string,
  reorder: (course: EditableCourse) => EditableCourse,
): CachedCourses => {
  const filters = editableCourseQueries(courseId);
  const cachedCourses = queryClient.getQueriesData<GetBetaCourseByIdResponse>(filters);

  queryClient.setQueriesData<GetBetaCourseByIdResponse>(filters, (response) =>
    response ? { ...response, data: reorder(response.data) } : response,
  );

  return cachedCourses;
};

export const restoreCachedCourses = (cachedCourses: CachedCourses | undefined) =>
  cachedCourses?.forEach(([queryKey, response]) =>
    queryClient.setQueryData<GetBetaCourseByIdResponse>(queryKey, response),
  );
