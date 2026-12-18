import type { SupportedLanguages } from "@repo/shared";
import type { SQL } from "drizzle-orm";
import type { UUIDType } from "src/common";
import type { SortEnrolledStudentsOptions } from "src/courses/schemas/courseQuery";
import type { GroupsFilterSchema } from "src/group/group.types";

export type LearningPathEnrolledStudentsQuery = {
  learningPathId: UUIDType;
  keyword?: string;
  sort?: SortEnrolledStudentsOptions;
  groups?: GroupsFilterSchema;
  page?: number;
  perPage?: number;
  learnerScope?: SQL;
  managedByUserId?: UUIDType;
};

export type LearningPathListQuery = {
  page?: number;
  perPage?: number;
  language?: SupportedLanguages;
  searchQuery?: string;
  visibility?: { canReadAll: boolean; canReadOwn: boolean; studentId: UUIDType };
  scopeCondition?: SQL;
};

export type LearningPathEnrolledStudentsFilters = Omit<
  LearningPathEnrolledStudentsQuery,
  "learningPathId" | "learnerScope" | "managedByUserId"
>;
