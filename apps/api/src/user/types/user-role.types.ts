import type { PermissionKey } from "@repo/shared";
import type { UUIDType } from "src/common";

/** The identity shared by a system role and its default rule set. */
export type SystemPermissionSetDefinition = {
  tenantId: UUIDType;
  name: string;
  slug: string;
};

export type UserAccess = {
  roleSlugs: string[];
  permissions: PermissionKey[];
};

export const ROLE_ASSIGNMENT_MODES = {
  REPLACE_EXISTING: "replace_existing",
  ADD_TO_NEW_USER: "add_to_new_user",
} as const;

export type RoleAssignmentMode = (typeof ROLE_ASSIGNMENT_MODES)[keyof typeof ROLE_ASSIGNMENT_MODES];
