import type { ContextualCourseTranslationType } from "../types/course.types";
import type { UUIDType } from "src/common";
import type { courseTranslationRuns } from "src/storage/schema";

export type CourseTranslationRun = typeof courseTranslationRuns.$inferSelect;
export type CourseTranslationJob = Pick<CourseTranslationRun, "tenantId" | "dispatchId"> & {
  runId: UUIDType;
};
export type CourseTranslationPlan = {
  fields: ContextualCourseTranslationType[];
  quizLessonIds: UUIDType[];
  baseLanguage: string;
};
export type CourseTranslationLease = Pick<CourseTranslationRun, "id" | "dispatchId" | "epoch">;

export const COURSE_TRANSLATION_JOB = "translate-course";
export const COURSE_TRANSLATION_BACKOFF = "course-translation";
export const COURSE_TRANSLATION_RETRY_LIMIT = 4;
