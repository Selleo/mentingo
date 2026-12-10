import type { COURSE_VERSION_AUDIENCES } from "./course-version.constants";
import type { SQLWrapper } from "drizzle-orm";
import type { UUIDType } from "src/common";

export type PublishedCourseVersionInsert = {
  courseId: UUIDType;
  major: number;
  minor: number;
  publishedById: UUIDType | null;
};

export type CourseVersionAudience =
  (typeof COURSE_VERSION_AUDIENCES)[keyof typeof COURSE_VERSION_AUDIENCES];

export type CourseVersionViewer =
  | { audience: typeof COURSE_VERSION_AUDIENCES.LEARNER; studentId: UUIDType | SQLWrapper }
  | { audience: typeof COURSE_VERSION_AUDIENCES.PUBLISHED }
  | { audience: typeof COURSE_VERSION_AUDIENCES.AUTHORING };
