import { SYSTEM_ROLE_TRANSLATION_KEYS } from "~/utils/getSystemRoleLabel";

import type { TFunction } from "i18next";
import type { RoleOption } from "~/api/queries/admin/useRoles";

export const getRoleLabel = (roleSlug: string, t: TFunction, roles?: RoleOption[]): string => {
  const role = roles?.find((item) => item.slug === roleSlug);
  const translationKey =
    SYSTEM_ROLE_TRANSLATION_KEYS[roleSlug as keyof typeof SYSTEM_ROLE_TRANSLATION_KEYS];

  if (role?.isSystem && translationKey) {
    return t(translationKey);
  }

  return role?.name || roleSlug;
};
