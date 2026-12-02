import { Inject, Injectable } from "@nestjs/common";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { getSupportModeContext } from "src/common/helpers/support-mode-context";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  permissionRoleRuleSets,
  permissionRoles,
  permissionRuleSetPermissions,
  settings,
} from "src/storage/schema";
import { settingsToJSONBuildObject } from "src/utils/settings-to-json-build-object";

import {
  mergeSettingsValues,
  setSettingsValue,
  toggleSettingsValue,
} from "../utils/settings-sql.utils";

import type {
  AdminSettingsJSONContentSchema,
  SettingsJSONContentSchema,
} from "../schemas/settings.schema";
import type { PermissionKey } from "@repo/shared";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

export type StoredUserSettings = Record<string, unknown>;

@Injectable()
export class UserSettingsRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    @Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg,
  ) {}

  async runInTransaction<T>(callback: (transaction: DatabasePg) => Promise<T>) {
    return this.db.transaction(callback);
  }

  async findUserSettings(
    userId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ): Promise<StoredUserSettings | undefined> {
    const [userSettingsRow] = await dbInstance
      .select({ settings: sql<StoredUserSettings>`${settings.settings}` })
      .from(settings)
      .where(eq(settings.userId, userId));

    return userSettingsRow?.settings;
  }

  async findUserSettingsForUpdate(
    userId: UUIDType,
    transaction: DatabasePg,
  ): Promise<StoredUserSettings | undefined> {
    const [userSettingsRow] = await transaction
      .select({ settings: sql<StoredUserSettings>`${settings.settings}` })
      .from(settings)
      .where(eq(settings.userId, userId))
      .for("update");

    return userSettingsRow?.settings;
  }

  async findUserSettingsWithoutDashboard(
    userId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ): Promise<SettingsJSONContentSchema | undefined> {
    const [userSettingsRow] = await dbInstance
      .select({ settings: this.selectSettingsWithoutDashboard() })
      .from(settings)
      .where(eq(settings.userId, userId));

    return userSettingsRow?.settings;
  }

  /** In a support session this reads the support agent's own settings from their home tenant. */
  async findCurrentUserSettingsWithoutDashboard(currentUser: CurrentUserType) {
    const { dbInstance, sourceUserId } = getSupportModeContext(currentUser, this.db, this.dbAdmin);

    return this.findUserSettingsWithoutDashboard(sourceUserId, dbInstance);
  }

  /** `userId: null` addresses the tenant's global settings row. */
  async findSettingsOwnedBy(
    userId: UUIDType | null,
    dbInstance: DatabasePg = this.db,
  ): Promise<SettingsJSONContentSchema | undefined> {
    const [settingsRow] = await dbInstance
      .select({ settings: sql<SettingsJSONContentSchema>`${settings.settings}` })
      .from(settings)
      .where(userId === null ? isNull(settings.userId) : eq(settings.userId, userId));

    return settingsRow?.settings;
  }

  async insertSettings(
    userId: UUIDType | null,
    settingsDocument: SettingsJSONContentSchema,
    dbInstance: DatabasePg = this.db,
  ): Promise<SettingsJSONContentSchema> {
    const [insertedSettings] = await dbInstance
      .insert(settings)
      .values({ userId, settings: settingsToJSONBuildObject(settingsDocument) })
      .returning({ settings: sql<SettingsJSONContentSchema>`${settings.settings}` });

    return insertedSettings.settings;
  }

  async insertSettingsForUsers(
    userSettings: { userId: UUIDType; settingsDocument: SettingsJSONContentSchema }[],
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance.insert(settings).values(
      userSettings.map(({ userId, settingsDocument }) => ({
        userId,
        settings: settingsToJSONBuildObject(settingsDocument),
      })),
    );
  }

  async replaceUserSettings(
    userId: UUIDType,
    settingsDocument: StoredUserSettings,
    dbInstance: DatabasePg = this.db,
  ): Promise<SettingsJSONContentSchema> {
    const [updatedSettings] = await dbInstance
      .update(settings)
      .set({ settings: settingsToJSONBuildObject(settingsDocument) })
      .where(eq(settings.userId, userId))
      .returning({ settings: this.selectSettingsWithoutDashboard() });

    return updatedSettings?.settings;
  }

  async mergeUserSettings(
    userId: UUIDType,
    values: Record<string, unknown>,
  ): Promise<SettingsJSONContentSchema | undefined> {
    const [updatedSettings] = await this.db
      .update(settings)
      .set({ settings: mergeSettingsValues(values) })
      .where(eq(settings.userId, userId))
      .returning({ settings: this.selectSettingsWithoutDashboard() });

    return updatedSettings?.settings;
  }

  async updateUserSettingValue(
    userId: UUIDType,
    settingKey: string,
    value: unknown,
  ): Promise<AdminSettingsJSONContentSchema> {
    const [updatedSettings] = await this.db
      .update(settings)
      .set({ settings: setSettingsValue(settingKey, value) })
      .where(eq(settings.userId, userId))
      .returning({ settings: sql<AdminSettingsJSONContentSchema>`${settings.settings}` });

    return updatedSettings?.settings;
  }

  async toggleUserSettingValue(
    userId: UUIDType,
    settingKey: string,
  ): Promise<AdminSettingsJSONContentSchema> {
    const [updatedSettings] = await this.db
      .update(settings)
      .set({ settings: toggleSettingsValue(settingKey, false) })
      .where(eq(settings.userId, userId))
      .returning({ settings: sql<AdminSettingsJSONContentSchema>`${settings.settings}` });

    return updatedSettings?.settings;
  }

  async findPermissionsForRoleSlugs(
    roleSlugs: string[],
    dbInstance: DatabasePg = this.db,
  ): Promise<PermissionKey[]> {
    const permissionRows = await dbInstance
      .select({ permission: permissionRuleSetPermissions.permission })
      .from(permissionRoles)
      .innerJoin(
        permissionRoleRuleSets,
        and(
          eq(permissionRoleRuleSets.roleId, permissionRoles.id),
          eq(permissionRoleRuleSets.tenantId, permissionRoles.tenantId),
        ),
      )
      .innerJoin(
        permissionRuleSetPermissions,
        and(
          eq(permissionRuleSetPermissions.ruleSetId, permissionRoleRuleSets.ruleSetId),
          eq(permissionRuleSetPermissions.tenantId, permissionRoleRuleSets.tenantId),
        ),
      )
      .where(inArray(permissionRoles.slug, roleSlugs));

    return permissionRows.map(({ permission }) => permission as PermissionKey);
  }

  private selectSettingsWithoutDashboard() {
    return sql<SettingsJSONContentSchema>`${settings.settings} - 'dashboard'`;
  }
}
