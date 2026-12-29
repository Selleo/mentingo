import { SYSTEM_ROLE_SLUGS } from "@repo/shared";

export const ROLES_WITHOUT_BILLING = Object.values(SYSTEM_ROLE_SLUGS)
  .filter((roleSlug) => roleSlug !== SYSTEM_ROLE_SLUGS.ADMIN)
  .map((roleSlug) => ({ roleSlug }));

export const UNCOUNTED_USERS = [
  { description: "an archived user", change: { archived: true } },
  { description: "a deleted user", change: { deletedAt: "2027-01-10T10:00:00.000Z" } },
];
