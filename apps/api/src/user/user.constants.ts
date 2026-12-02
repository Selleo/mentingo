import { SYSTEM_ROLE_SLUGS, type SystemRoleSlug } from "@repo/shared";

export const AVATAR_ALLOWED_TYPES = ["image/jpeg"];

export const AVATAR_MAX_RESOLUTION = {
  width: 1024,
  height: 1024,
};

export const AVATAR_ASPECT_RATIO = 1 / 1;

export const USER_SHORT_INACTIVITY_DAYS = 14;
export const USER_LONG_INACTIVITY_DAYS = 30;

export const ADMIN_USERS_PAGE_PATH = "/admin/users";

export const SYSTEM_ROLE_DISPLAY_NAMES: Record<SystemRoleSlug, string> = {
  [SYSTEM_ROLE_SLUGS.ADMIN]: "Admin",
  [SYSTEM_ROLE_SLUGS.CONTENT_CREATOR]: "Content Creator",
  [SYSTEM_ROLE_SLUGS.TRAINER]: "Trainer",
  [SYSTEM_ROLE_SLUGS.GROUP_MANAGER]: "Group Manager",
  [SYSTEM_ROLE_SLUGS.REVIEWER]: "Reviewer",
  [SYSTEM_ROLE_SLUGS.STUDENT]: "Student",
};

/** Lower numbers are listed first wherever a user's roles are shown. */
export const SYSTEM_ROLE_PRIORITY: Record<string, number> = {
  [SYSTEM_ROLE_SLUGS.ADMIN]: 0,
  [SYSTEM_ROLE_SLUGS.CONTENT_CREATOR]: 1,
  [SYSTEM_ROLE_SLUGS.TRAINER]: 2,
  [SYSTEM_ROLE_SLUGS.GROUP_MANAGER]: 3,
  [SYSTEM_ROLE_SLUGS.REVIEWER]: 4,
  [SYSTEM_ROLE_SLUGS.STUDENT]: 5,
};

export const DELETED_USER_NAME = "deleted user";
export const DELETED_USER_EMAIL_DOMAIN = "user.com";
