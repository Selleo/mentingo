import { Inject, Injectable } from "@nestjs/common";
import { calculateTenantAllowedUsersCount, PERMISSIONS } from "@repo/shared";
import { and, count, eq, isNotNull, isNull, lte, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { userHasPermissionCondition } from "src/common/permissions/permission-sql.utils";
import { DB } from "src/storage/db/db.providers";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { tenants, users } from "src/storage/schema";

@Injectable()
export class UserLimitEnforcementRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {}

  /**
   * Whether the user is kept out because the tenant has more users than its enforced limit allows.
   * Counted anew every time, so archiving users or raising the limit lets everyone back in at once.
   * Admins are never kept out, because only they can bring the numbers down.
   */
  async isUserKeptOut(tenantId: string, userId: string): Promise<boolean> {
    return this.tenantDbRunnerService.runWithTenant(tenantId, async () => {
      const allowedUsersCount = await this.findEnforcedAllowedUsersCount(tenantId);

      if (allowedUsersCount === null) return false;

      const [activeUsers] = await this.db
        .select({ total: count() })
        .from(users)
        .where(
          and(eq(users.tenantId, tenantId), eq(users.archived, false), isNull(users.deletedAt)),
        );

      if (activeUsers.total <= allowedUsersCount) return false;

      return !(await this.isTenantAdmin(tenantId, userId));
    });
  }

  private async findEnforcedAllowedUsersCount(tenantId: string): Promise<number | null> {
    const [tenant] = await this.db
      .select({
        maxUsers: tenants.maxUsers,
        maxUsersOverflowPercentage: tenants.maxUsersOverflowPercentage,
      })
      .from(tenants)
      .where(
        and(
          eq(tenants.id, tenantId),
          isNotNull(tenants.maxUsers),
          lte(tenants.userLimitEnforcedFrom, sql`now()`),
        ),
      )
      .limit(1);

    if (!tenant || tenant.maxUsers === null) return null;

    return calculateTenantAllowedUsersCount(tenant.maxUsers, tenant.maxUsersOverflowPercentage);
  }

  private async isTenantAdmin(tenantId: string, userId: string): Promise<boolean> {
    const [admin] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.id, userId),
          eq(users.tenantId, tenantId),
          userHasPermissionCondition(this.db, users.id, users.tenantId, PERMISSIONS.TENANT_MANAGE),
        ),
      )
      .limit(1);

    return Boolean(admin);
  }
}
