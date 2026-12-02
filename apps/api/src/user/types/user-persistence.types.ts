import type { userDetails, users } from "src/storage/schema";
import type { SortUserFieldsOptions, UsersFilterSchema } from "src/user/schemas/userQuery";

export type UserInsert = typeof users.$inferInsert;

export type UserFieldUpdates = Partial<
  Pick<UserInsert, "firstName" | "lastName" | "email" | "archived" | "avatarReference">
>;

export type UserDetailsInsert = typeof userDetails.$inferInsert;

export type UserDetailsFieldUpdates = Partial<
  Pick<UserDetailsInsert, "description" | "contactEmail" | "contactPhoneNumber" | "jobTitle">
>;

/** What a deleted user's row is overwritten with, so it no longer identifies the person. */
export type AnonymizedUserIdentity = Pick<UserInsert, "email" | "firstName" | "lastName">;

export type UserListQuery = {
  filters: UsersFilterSchema;
  sort: SortUserFieldsOptions;
  page: number;
  perPage: number;
};

export type StudentEnrollmentStatistics = {
  courseId: string;
  courseCompleted: boolean;
  isPaid: boolean;
};
