import { Inject, Injectable } from "@nestjs/common";
import { PERMISSIONS, type TenantUserCapacityAlertLevel } from "@repo/shared";
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { userHasPermissionCondition } from "src/common/permissions/permission-sql.utils";
import { DB } from "src/storage/db/db.providers";
import { settings, tenants, users } from "src/storage/schema";

import type {
  TenantUserCapacityAlertRecipient,
  TenantUserLimit,
} from "src/user/types/tenant-user-limit.types";

@Injectable()
export class UserLimitRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  /** Locks the tenant row so concurrent user creations in the tenant check the limit one by one. */
  async lockTenantUserLimit(
    tenantId: UUIDType,
    dbInstance: DatabasePg,
  ): Promise<TenantUserLimit | null> {
    const [tenantUserLimit] = await dbInstance
      .select({
        maxUsers: tenants.maxUsers,
        maxUsersOverflowPercentage: tenants.maxUsersOverflowPercentage,
        userCapacityAlertLevel: tenants.userCapacityAlertLevel,
      })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .for("no key update");

    return tenantUserLimit ?? null;
  }

  async countActiveUsers(tenantId: UUIDType, dbInstance: DatabasePg = this.db): Promise<number> {
    const [{ activeUsersCount }] = await dbInstance
      .select({ activeUsersCount: count() })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.archived, false), isNull(users.deletedAt)));

    return activeUsersCount;
  }

  async updateUserCapacityAlertLevel(
    tenantId: UUIDType,
    userCapacityAlertLevel: TenantUserCapacityAlertLevel,
    dbInstance: DatabasePg,
  ) {
    await dbInstance
      .update(tenants)
      .set({ userCapacityAlertLevel })
      .where(eq(tenants.id, tenantId));
  }

  /** Active tenant admins, oldest first. */
  async findUserCapacityAlertRecipients(
    tenantId: UUIDType,
    dbInstance: DatabasePg,
  ): Promise<(TenantUserCapacityAlertRecipient & { language: string | null })[]> {
    return dbInstance
      .select({
        id: users.id,
        email: users.email,
        language: sql<string | null>`${settings.settings}->>'language'`,
      })
      .from(users)
      .leftJoin(settings, and(eq(settings.userId, users.id), eq(settings.tenantId, users.tenantId)))
      .where(
        and(
          eq(users.tenantId, tenantId),
          eq(users.archived, false),
          isNull(users.deletedAt),
          userHasPermissionCondition(
            dbInstance,
            users.id,
            users.tenantId,
            PERMISSIONS.TENANT_MANAGE,
          ),
        ),
      )
      .orderBy(asc(users.createdAt), asc(users.id));
  }
}
