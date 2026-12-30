import {
  COURSE_TYPE,
  COURSE_FEATURE,
  COURSE_ORIGIN_TYPES,
  isCourseFeatureEnabledForCourseType,
} from "@repo/shared";

import type { GetCourseResponse } from "~/api/generated-api";

export function canEditLessons(course: GetCourseResponse["data"], isAdminExperience: boolean) {
  return (
    isAdminExperience &&
    !course.isContentReadonly &&
    course.originType !== COURSE_ORIGIN_TYPES.EXPORTED &&
    isCourseFeatureEnabledForCourseType(
      course.courseType ?? COURSE_TYPE.DEFAULT,
      COURSE_FEATURE.CURRICULUM_EDITING,
    )
  );
}
