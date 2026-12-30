import type { GetCourseResponse } from "~/api/generated-api";

type CourseLanguages = Pick<
  GetCourseResponse["data"],
  "availableLocales" | "authoringAvailableLocales"
>;

/** Editors also work in languages added to the course's draft; learners see published ones only. */
export const editableCourseLocales = (course: CourseLanguages) =>
  course.authoringAvailableLocales ?? course.availableLocales;
