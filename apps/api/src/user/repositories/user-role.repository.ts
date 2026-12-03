import { Inject, Injectable } from "@nestjs/common";
import { SYSTEM_ROLE_SLUGS, type PermissionKey } from "@repo/shared";
import { and, asc, eq, getTableColumns, inArray, not, sql } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { DB } from "src/storage/db/db.providers";
import {
  permissionRoleRuleSets,
  permissionRoles,
  permissionRuleSetPermissions,
  permissionRuleSets,
  permissionUserRoles,
} from "src/storage/schema";

import type { SystemPermissionSetDefinition } from "src/user/types/user-role.types";

@Injectable()
export class UserRoleRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async findTenantRoles(tenantId: UUIDType, excludedRoleSlugs: string[]) {
    const conditions = [eq(permissionRoles.tenantId, tenantId)];

    if (excludedRoleSlugs.length) {
      conditions.push(not(inArray(permissionRoles.slug, excludedRoleSlugs)));
    }

    return this.db
      .select({ ...getTableColumns(permissionRoles) })
      .from(permissionRoles)
      .where(and(...conditions))
      .orderBy(
        sql<number>`
          CASE
            WHEN ${permissionRoles.slug} = ${SYSTEM_ROLE_SLUGS.ADMIN} THEN 0
            WHEN ${permissionRoles.slug} = ${SYSTEM_ROLE_SLUGS.CONTENT_CREATOR} THEN 1
            WHEN ${permissionRoles.slug} = ${SYSTEM_ROLE_SLUGS.TRAINER} THEN 2
            WHEN ${permissionRoles.slug} = ${SYSTEM_ROLE_SLUGS.GROUP_MANAGER} THEN 3
            WHEN ${permissionRoles.slug} = ${SYSTEM_ROLE_SLUGS.REVIEWER} THEN 4
            WHEN ${permissionRoles.slug} = ${SYSTEM_ROLE_SLUGS.STUDENT} THEN 5
            ELSE 999
          END
        `,
        asc(permissionRoles.name),
      );
  }

  async upsertSystemRole(
    definition: SystemPermissionSetDefinition,
    dbInstance: DatabasePg = this.db,
  ) {
    const [role] = await dbInstance
      .insert(permissionRoles)
      .values({ ...definition, isSystem: true })
      .onConflictDoUpdate({
        target: [permissionRoles.tenantId, permissionRoles.slug],
        set: { name: definition.name, isSystem: true, updatedAt: sql`NOW()` },
      })
      .returning({ id: permissionRoles.id });

    return role;
  }

  async upsertSystemRuleSet(
    definition: SystemPermissionSetDefinition,
    dbInstance: DatabasePg = this.db,
  ) {
    const [ruleSet] = await dbInstance
      .insert(permissionRuleSets)
      .values({ ...definition, isSystem: true })
      .onConflictDoUpdate({
        target: [permissionRuleSets.tenantId, permissionRuleSets.slug],
        set: { name: definition.name, isSystem: true, updatedAt: sql`NOW()` },
      })
      .returning({ id: permissionRuleSets.id });

    return ruleSet;
  }

  async linkRoleToRuleSet(
    link: { tenantId: UUIDType; roleId: UUIDType; ruleSetId: UUIDType },
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .insert(permissionRoleRuleSets)
      .values(link)
      .onConflictDoNothing({
        target: [permissionRoleRuleSets.roleId, permissionRoleRuleSets.ruleSetId],
      });
  }

  async deleteRuleSetPermissions(
    tenantId: UUIDType,
    ruleSetId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .delete(permissionRuleSetPermissions)
      .where(
        and(
          eq(permissionRuleSetPermissions.ruleSetId, ruleSetId),
          eq(permissionRuleSetPermissions.tenantId, tenantId),
        ),
      );
  }

  async insertRuleSetPermissions(
    tenantId: UUIDType,
    ruleSetId: UUIDType,
    permissions: PermissionKey[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (!permissions.length) return;

    await dbInstance
      .insert(permissionRuleSetPermissions)
      .values(permissions.map((permission) => ({ tenantId, ruleSetId, permission })))
      .onConflictDoNothing({
        target: [permissionRuleSetPermissions.ruleSetId, permissionRuleSetPermissions.permission],
      });
  }

  async findPermissionsForRoleSlugs(
    roleSlugs: string[],
    tenantId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    if (!roleSlugs.length) return [];

    return dbInstance
      .selectDistinct({ permission: permissionRuleSetPermissions.permission })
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
      .where(and(eq(permissionRoles.tenantId, tenantId), inArray(permissionRoles.slug, roleSlugs)));
  }

  async findUserRoleSlugs(userId: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({ roleSlug: permissionRoles.slug })
      .from(permissionUserRoles)
      .innerJoin(
        permissionRoles,
        and(
          eq(permissionRoles.id, permissionUserRoles.roleId),
          eq(permissionRoles.tenantId, permissionUserRoles.tenantId),
        ),
      )
      .where(eq(permissionUserRoles.userId, userId));
  }

  async findUserPermissions(userId: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({ permission: permissionRuleSetPermissions.permission })
      .from(permissionUserRoles)
      .innerJoin(
        permissionRoles,
        and(
          eq(permissionRoles.id, permissionUserRoles.roleId),
          eq(permissionRoles.tenantId, permissionUserRoles.tenantId),
        ),
      )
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
      .where(eq(permissionUserRoles.userId, userId));
  }

  async findTenantRolesBySlugs(
    tenantId: UUIDType,
    roleSlugs: string[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (!roleSlugs.length) return [];

    return dbInstance
      .select({ id: permissionRoles.id, slug: permissionRoles.slug })
      .from(permissionRoles)
      .where(and(eq(permissionRoles.tenantId, tenantId), inArray(permissionRoles.slug, roleSlugs)));
  }

  async deleteUserRoleAssignments(userId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance.delete(permissionUserRoles).where(eq(permissionUserRoles.userId, userId));
  }

  async insertUserRoleAssignments(
    userId: UUIDType,
    tenantId: UUIDType,
    roleIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (!roleIds.length) return;

    await dbInstance
      .insert(permissionUserRoles)
      .values(roleIds.map((roleId) => ({ userId, roleId, tenantId })));
  }
}
