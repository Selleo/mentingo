import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { AUTH_ERROR_KEYS } from "@repo/shared";

import { USER_SETTINGS_NOT_FOUND_MESSAGE } from "../constants/settings.constants";
import { updateSettingsBodySchema } from "../schemas/update-settings.schema";

import { UserSettingsRepository } from "./user-settings.repository";
import { getDefaultSettingsForPermissions } from "./user-settings.utils";

import type {
  AdminSettingsJSONContentSchema,
  SettingsJSONContentSchema,
} from "../schemas/settings.schema";
import type {
  UpdateNotificationPreferencesBody,
  UpdateSettingsBody,
} from "../schemas/update-settings.schema";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type {
  CreateSettingsForUsersGroup,
  CreateSettingsForUsersItem,
} from "src/settings/types/create-settings-for-users.types";

const ADMIN_NOTIFICATION_SETTING_KEYS = {
  NEW_USER: "adminNewUserNotification",
  FINISHED_COURSE: "adminFinishedCourseNotification",
  OVERDUE_COURSE: "adminOverdueCourseNotification",
} as const;

type AdminNotificationSettingKey =
  (typeof ADMIN_NOTIFICATION_SETTING_KEYS)[keyof typeof ADMIN_NOTIFICATION_SETTING_KEYS];

@Injectable()
export class UserSettingsService {
  constructor(private readonly userSettingsRepository: UserSettingsRepository) {}

  async getCurrentUserSettings(currentUser: CurrentUserType): Promise<SettingsJSONContentSchema> {
    const userSettings =
      await this.userSettingsRepository.findCurrentUserSettingsWithoutDashboard(currentUser);

    if (!userSettings) throw new NotFoundException(USER_SETTINGS_NOT_FOUND_MESSAGE);

    return userSettings;
  }

  async getUserSettings(
    userId: UUIDType,
    dbInstance?: DatabasePg,
  ): Promise<SettingsJSONContentSchema> {
    const userSettings = await this.userSettingsRepository.findUserSettingsWithoutDashboard(
      userId,
      dbInstance,
    );

    if (!userSettings) throw new NotFoundException(USER_SETTINGS_NOT_FOUND_MESSAGE);

    return userSettings;
  }

  async updateUserSettings(
    userId: UUIDType,
    updatedSettings: UpdateSettingsBody,
  ): Promise<SettingsJSONContentSchema> {
    const currentSettings = await this.getStoredUserSettings(userId);
    const allowedKeys = Object.keys(updateSettingsBodySchema.properties);

    if (Object.keys(updatedSettings).some((settingKey) => !allowedKeys.includes(settingKey))) {
      throw new BadRequestException(AUTH_ERROR_KEYS.INVALID_SETTINGS_UPDATE);
    }

    return this.userSettingsRepository.replaceUserSettings(userId, {
      ...currentSettings,
      ...updatedSettings,
    });
  }

  async updateNotificationPreferences(
    userId: UUIDType,
    preferences: UpdateNotificationPreferencesBody,
  ): Promise<SettingsJSONContentSchema> {
    const updatedSettings = await this.userSettingsRepository.mergeUserSettings(
      userId,
      preferences,
    );

    if (!updatedSettings) throw new NotFoundException(USER_SETTINGS_NOT_FOUND_MESSAGE);

    return updatedSettings;
  }

  async updateAdminNewUserNotification(userId: UUIDType) {
    return this.toggleAdminNotification(userId, ADMIN_NOTIFICATION_SETTING_KEYS.NEW_USER);
  }

  async updateAdminFinishedCourseNotification(userId: UUIDType) {
    return this.toggleAdminNotification(userId, ADMIN_NOTIFICATION_SETTING_KEYS.FINISHED_COURSE);
  }

  async updateAdminSetOverdueCourseNotificationForUser(userId: UUIDType) {
    return this.toggleAdminNotification(userId, ADMIN_NOTIFICATION_SETTING_KEYS.OVERDUE_COURSE);
  }

  async updateConfigWarningDismissed(
    userId: UUIDType,
    dismissed: boolean,
  ): Promise<AdminSettingsJSONContentSchema> {
    await this.getStoredUserSettings(userId);

    return this.userSettingsRepository.updateUserSettingValue(
      userId,
      "configWarningDismissed",
      dismissed,
    );
  }

  /**
   * Returns the settings stored for `userId` (`null` for the tenant's global row), creating them
   * from the defaults of the given roles when missing.
   */
  async createSettingsIfNotExists(
    userId: UUIDType | null,
    roleSlugs: string[],
    customSettings?: Partial<SettingsJSONContentSchema>,
    dbInstance?: DatabasePg,
  ): Promise<SettingsJSONContentSchema> {
    if (userId !== null && !userId) throw new UnauthorizedException("User not authenticated");

    const existingSettings = await this.userSettingsRepository.findSettingsOwnedBy(
      userId,
      dbInstance,
    );

    if (existingSettings) return existingSettings;

    const defaultSettings = await this.getDefaultSettingsForRoles(roleSlugs, dbInstance);

    return this.userSettingsRepository.insertSettings(
      userId,
      { ...defaultSettings, ...customSettings },
      dbInstance,
    );
  }

  /** Creates default settings for many users, resolving role permissions once per role set. */
  async createSettingsForUsers(
    userSettings: CreateSettingsForUsersItem[],
    dbInstance?: DatabasePg,
  ): Promise<void> {
    if (!userSettings.length) return;

    const settingsRows = [];

    for (const settingsGroup of this.groupUsersBySettingsInputs(userSettings)) {
      const defaultSettings = await this.getDefaultSettingsForRoles(
        settingsGroup.roleSlugs,
        dbInstance,
      );
      const settingsDocument = { ...defaultSettings, ...settingsGroup.customSettings };

      settingsRows.push(...settingsGroup.userIds.map((userId) => ({ userId, settingsDocument })));
    }

    await this.userSettingsRepository.insertSettingsForUsers(settingsRows, dbInstance);
  }

  private async toggleAdminNotification(
    userId: UUIDType,
    settingKey: AdminNotificationSettingKey,
  ): Promise<AdminSettingsJSONContentSchema> {
    const currentSettings = await this.getStoredUserSettings(userId);

    return this.userSettingsRepository.updateUserSettingValue(
      userId,
      settingKey,
      currentSettings[settingKey] !== true,
    );
  }

  private async getStoredUserSettings(userId: UUIDType) {
    const storedSettings = await this.userSettingsRepository.findUserSettings(userId);

    if (!storedSettings) throw new NotFoundException(USER_SETTINGS_NOT_FOUND_MESSAGE);

    return storedSettings;
  }

  private async getDefaultSettingsForRoles(roleSlugs: string[], dbInstance?: DatabasePg) {
    const permissions = roleSlugs.length
      ? await this.userSettingsRepository.findPermissionsForRoleSlugs(roleSlugs, dbInstance)
      : [];

    return getDefaultSettingsForPermissions(permissions);
  }

  private groupUsersBySettingsInputs(
    userSettings: CreateSettingsForUsersItem[],
  ): CreateSettingsForUsersGroup[] {
    const settingsGroups = new Map<string, CreateSettingsForUsersGroup>();

    for (const userSetting of userSettings) {
      const uniqueRoleSlugs = [...new Set(userSetting.roleSlugs)].sort();
      const groupKey = JSON.stringify({
        roleSlugs: uniqueRoleSlugs,
        customSettings: userSetting.customSettings ?? {},
      });
      const settingsGroup = settingsGroups.get(groupKey);

      if (settingsGroup) {
        settingsGroup.userIds.push(userSetting.userId);
        continue;
      }

      settingsGroups.set(groupKey, {
        roleSlugs: uniqueRoleSlugs,
        customSettings: userSetting.customSettings,
        userIds: [userSetting.userId],
      });
    }

    return [...settingsGroups.values()];
  }
}
