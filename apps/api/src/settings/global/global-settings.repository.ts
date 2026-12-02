import { Inject, Injectable } from "@nestjs/common";
import { SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { permissionRoles, permissionUserRoles, settings, users } from "src/storage/schema";

import { settingsWithoutKey } from "../utils/settings-sql.utils";

import type { GlobalSettingsJSONContentSchema } from "../schemas/settings.schema";
import type { GlobalSettingsRecord } from "../types/global-settings.types";
import type { SQL } from "drizzle-orm";
import type { UUIDType } from "src/common";

@Injectable()
export class GlobalSettingsRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    @Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg,
  ) {}

  async runInTransaction<T>(
    callback: (transaction: DatabasePg) => Promise<T>,
    existingTransaction?: DatabasePg,
  ): Promise<T> {
    if (existingTransaction) return callback(existingTransaction);

    return this.db.transaction(callback);
  }

  async findGlobalSettingsForUpdate(
    dbInstance: DatabasePg,
  ): Promise<GlobalSettingsRecord | undefined> {
    const [globalSettingsRecord] = await dbInstance
      .select({ id: settings.id, settings: this.selectPublicGlobalSettings() })
      .from(settings)
      .where(isNull(settings.userId))
      .for("update");

    return globalSettingsRecord;
  }

  async findGlobalSettings(): Promise<GlobalSettingsRecord | undefined> {
    const [globalSettingsRecord] = await this.db
      .select({ id: settings.id, settings: this.selectPublicGlobalSettings() })
      .from(settings)
      .where(isNull(settings.userId));

    return globalSettingsRecord;
  }

  /** Reads another tenant's global settings; callers must already be authorized for that tenant. */
  async findGlobalSettingsByTenantId(
    tenantId: UUIDType,
  ): Promise<GlobalSettingsRecord | undefined> {
    const [globalSettingsRecord] = await this.dbAdmin
      .select({ id: settings.id, settings: this.selectPublicGlobalSettings() })
      .from(settings)
      .where(and(eq(settings.tenantId, tenantId), isNull(settings.userId)));

    return globalSettingsRecord;
  }

  async updateGlobalSettings(
    settingsUpdate: SQL,
    dbInstance: DatabasePg = this.db,
  ): Promise<GlobalSettingsRecord> {
    const [updatedGlobalSettingsRecord] = await dbInstance
      .update(settings)
      .set({ settings: settingsUpdate, updatedAt: new Date().toISOString() })
      .where(isNull(settings.userId))
      .returning({ id: settings.id, settings: this.selectPublicGlobalSettings() });

    return updatedGlobalSettingsRecord;
  }

  async clearFeaturedCourses(courseIds: UUIDType[], dbInstance: DatabasePg = this.db) {
    await dbInstance
      .update(settings)
      .set({ settings: settingsWithoutKey("featuredCourseId") })
      .where(
        and(
          isNull(settings.userId),
          inArray(sql<string>`${settings.settings}->>'featuredCourseId'`, courseIds),
        ),
      );
  }

  async countActiveTrainers(): Promise<number> {
    return this.countActiveTrainersWithin(this.db);
  }

  async countActiveTrainersByTenantId(tenantId: UUIDType): Promise<number> {
    return this.countActiveTrainersWithin(this.dbAdmin, tenantId);
  }

  private async countActiveTrainersWithin(dbInstance: DatabasePg, tenantId?: UUIDType) {
    const conditions = [
      eq(permissionRoles.slug, SYSTEM_ROLE_SLUGS.TRAINER),
      isNull(users.deletedAt),
      eq(users.archived, false),
    ];

    if (tenantId) conditions.push(eq(permissionUserRoles.tenantId, tenantId));

    const [trainerCount] = await dbInstance
      .select({ totalItems: count() })
      .from(permissionUserRoles)
      .innerJoin(
        permissionRoles,
        and(
          eq(permissionRoles.id, permissionUserRoles.roleId),
          eq(permissionRoles.tenantId, permissionUserRoles.tenantId),
        ),
      )
      .innerJoin(
        users,
        and(
          eq(users.id, permissionUserRoles.userId),
          eq(users.tenantId, permissionUserRoles.tenantId),
        ),
      )
      .where(and(...conditions));

    return trainerCount?.totalItems ?? 0;
  }

  private selectPublicGlobalSettings() {
    return sql<GlobalSettingsJSONContentSchema>`${settings.settings} - 'userEmailTriggers'`;
  }
}
