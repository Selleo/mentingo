import { SYSTEM_ROLE_SLUGS, type SystemRoleSlug } from "@repo/shared";

import type { TFunction } from "i18next";

export const SYSTEM_ROLE_TRANSLATION_KEYS = {
  [SYSTEM_ROLE_SLUGS.ADMIN]: "common.roles.admin",
  [SYSTEM_ROLE_SLUGS.STUDENT]: "common.roles.student",
  [SYSTEM_ROLE_SLUGS.CONTENT_CREATOR]: "common.roles.contentCreator",
  [SYSTEM_ROLE_SLUGS.TRAINER]: "common.roles.trainer",
  [SYSTEM_ROLE_SLUGS.GROUP_MANAGER]: "common.roles.groupManager",
  [SYSTEM_ROLE_SLUGS.REVIEWER]: "common.roles.reviewer",
} as const satisfies Record<SystemRoleSlug, string>;

// Highest first: the label shown for a user with several system roles.
const SYSTEM_ROLE_PRIORITY: SystemRoleSlug[] = [
  SYSTEM_ROLE_SLUGS.ADMIN,
  SYSTEM_ROLE_SLUGS.CONTENT_CREATOR,
  SYSTEM_ROLE_SLUGS.TRAINER,
  SYSTEM_ROLE_SLUGS.GROUP_MANAGER,
  SYSTEM_ROLE_SLUGS.REVIEWER,
  SYSTEM_ROLE_SLUGS.STUDENT,
];

/** Translated label of the user's highest system role, or null when they only have custom roles. */
export const getPrimarySystemRoleLabel = (roleSlugs: string[], t: TFunction): string | null => {
  const primaryRole = SYSTEM_ROLE_PRIORITY.find((roleSlug) => roleSlugs.includes(roleSlug));

  return primaryRole ? t(SYSTEM_ROLE_TRANSLATION_KEYS[primaryRole]) : null;
};
