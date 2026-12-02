import type { SETTINGS_IMAGE_ASSET } from "../constants/settings-image.constants";
import type { GlobalSettingsJSONContentSchema } from "../schemas/settings.schema";
import type { SQL } from "drizzle-orm";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

export type GlobalSettingsRecord = {
  id: UUIDType;
  settings: GlobalSettingsJSONContentSchema;
};

export type SettingsImageAssetType =
  (typeof SETTINGS_IMAGE_ASSET)[keyof typeof SETTINGS_IMAGE_ASSET];

export type SettingsImageS3Keys = Pick<
  GlobalSettingsJSONContentSchema,
  | "platformLogoS3Key"
  | "platformSimpleLogoS3Key"
  | "certificateBackgroundImage"
  | "primaryColor"
  | "contrastColor"
>;

export type BooleanGlobalSettingKey = {
  [SettingKey in keyof GlobalSettingsJSONContentSchema]-?: NonNullable<
    GlobalSettingsJSONContentSchema[SettingKey]
  > extends boolean
    ? SettingKey
    : never;
}[keyof GlobalSettingsJSONContentSchema];

export type GlobalSettingsUpdate = {
  settingsUpdate: SQL;
  actor?: CurrentUserType;
  previousRecord?: GlobalSettingsRecord;
};
