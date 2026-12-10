import type { UUIDType } from "src/common";

export type PublishedCourseVersionInsert = {
  courseId: UUIDType;
  major: number;
  minor: number;
  publishedById: UUIDType | null;
};
