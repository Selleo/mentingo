import type { SupportedLanguages } from "@repo/shared";
import type { UUIDType } from "src/common";

export type PublishedCourse = {
  courseId: UUIDType;
  publisherId: UUIDType;
};

export type PublicCourseNameSource = {
  id: UUIDType;
  title: Record<string, string>;
  baseLanguage: SupportedLanguages;
  availableLocales: SupportedLanguages[];
};

export type NewPublicCourseLearner = {
  id: UUIDType;
  email: string;
  firstName: string;
  lastName: string;
  language: string | null;
};
