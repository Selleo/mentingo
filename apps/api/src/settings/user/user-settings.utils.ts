import { PERMISSIONS } from "@repo/shared";

import { DEFAULT_ADMIN_SETTINGS, DEFAULT_STUDENT_SETTINGS } from "../constants/settings.constants";

import type { SettingsJSONContentSchema } from "../schemas/settings.schema";
import type { PermissionKey } from "@repo/shared";

export function getDefaultSettingsForPermissions(
  permissions: PermissionKey[],
): SettingsJSONContentSchema {
  if (permissions.includes(PERMISSIONS.SETTINGS_MANAGE)) return DEFAULT_ADMIN_SETTINGS;

  return DEFAULT_STUDENT_SETTINGS;
}
