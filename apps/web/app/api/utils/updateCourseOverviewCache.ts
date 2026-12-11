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

/** What the course page cache held before an optimistic course update, to put back on failure. */
export type CourseOverviewCacheSnapshot = {
  availabilityCourse: CourseData | null | undefined;
  courseResponse: GetCourseResponse | undefined;
};

type RestoreCourseOverviewCacheOptions = {
  idOrSlug: string;
  language: SupportedLanguages;
  snapshot: CourseOverviewCacheSnapshot;
};

const getAvailabilityQueryKey = (idOrSlug: string, language: SupportedLanguages) => [
  ...getCourseQueryKey(idOrSlug, language),
  "availability",
];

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
}: UpdateCourseOverviewCacheOptions): CourseOverviewCacheSnapshot {
  const courseQueryKey = getCourseQueryKey(idOrSlug, language);
  const availabilityQueryKey = getAvailabilityQueryKey(idOrSlug, language);
  const snapshot: CourseOverviewCacheSnapshot = {
    availabilityCourse: queryClient.getQueryData<CourseData | null>(availabilityQueryKey),
    courseResponse: queryClient.getQueryData<GetCourseResponse>(courseQueryKey),
  };

  queryClient.setQueryData<GetCourseResponse>(courseQueryKey, (cachedResponse) =>
    cachedResponse
      ? { ...cachedResponse, data: applyCourseUpdate(cachedResponse.data, data, categoryTitle) }
      : cachedResponse,
  );

  // The course page reads the course from its availability query, so the saved values have to
  // land there too, or the page keeps showing the old ones until a reload.
  queryClient.setQueryData<CourseData | null>(availabilityQueryKey, (cachedCourse) =>
    cachedCourse ? applyCourseUpdate(cachedCourse, data, categoryTitle) : cachedCourse,
  );

  return snapshot;
}

export function restoreCourseOverviewCache({
  idOrSlug,
  language,
  snapshot,
}: RestoreCourseOverviewCacheOptions) {
  queryClient.setQueryData(getCourseQueryKey(idOrSlug, language), snapshot.courseResponse);
  queryClient.setQueryData(
    getAvailabilityQueryKey(idOrSlug, language),
    snapshot.availabilityCourse,
  );
}
