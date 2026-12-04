import { getCourseQueryKey } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";

import type { SupportedLanguages } from "@repo/shared";
import type { GetCourseResponse, UpdateCourseBody } from "~/api/generated-api";

type UpdateCourseOverviewCacheOptions = {
  categoryTitle?: string;
  data: UpdateCourseBody;
  idOrSlug: string;
  language: SupportedLanguages;
};

type CourseData = GetCourseResponse["data"];

const applyCourseUpdate = (
  course: CourseData,
  data: UpdateCourseBody,
  categoryTitle?: string,
): CourseData => ({
  ...course,
  ...(data.title !== undefined ? { title: data.title } : {}),
  ...(data.description !== undefined ? { description: data.description } : {}),
  ...(data.learningOutcomes !== undefined ? { learningOutcomes: data.learningOutcomes } : {}),
  ...(data.categoryId !== undefined
    ? {
        categoryId: data.categoryId,
        ...(categoryTitle !== undefined ? { category: categoryTitle } : {}),
      }
    : {}),
});

export function updateCourseOverviewCache({
  categoryTitle,
  data,
  idOrSlug,
  language,
}: UpdateCourseOverviewCacheOptions) {
  const courseQueryKey = getCourseQueryKey(idOrSlug, language);

  queryClient.setQueryData<GetCourseResponse>(courseQueryKey, (cachedResponse) =>
    cachedResponse
      ? { ...cachedResponse, data: applyCourseUpdate(cachedResponse.data, data, categoryTitle) }
      : cachedResponse,
  );

  // The course page reads the course from its availability query, so the saved values have to
  // land there too, or the page keeps showing the old ones until a reload.
  queryClient.setQueryData<CourseData | null>(
    [...courseQueryKey, "availability"],
    (cachedCourse) =>
      cachedCourse ? applyCourseUpdate(cachedCourse, data, categoryTitle) : cachedCourse,
  );
}
