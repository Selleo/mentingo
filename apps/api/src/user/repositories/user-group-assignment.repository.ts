import { Inject, Injectable } from "@nestjs/common";
import { and, asc, eq, inArray } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import { groupManagerGroups, groups, groupUsers } from "src/storage/schema";

@Injectable()
export class UserGroupAssignmentRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async findMemberGroups(userId: UUIDType, dbInstance: DatabasePg = this.db) {
    const localizedGroupName = this.localizationService.getLocalizedSqlField(
      groups.name,
      undefined,
      groups,
    );

    return dbInstance
      .select({ id: groups.id, name: localizedGroupName })
      .from(groupUsers)
      .innerJoin(groups, eq(groupUsers.groupId, groups.id))
      .where(eq(groupUsers.userId, userId))
      .orderBy(asc(localizedGroupName));
  }

  async findManagedGroups(userId: UUIDType, dbInstance: DatabasePg = this.db) {
    const localizedGroupName = this.localizationService.getLocalizedSqlField(
      groups.name,
      undefined,
      groups,
    );

    return dbInstance
      .select({ id: groups.id, name: localizedGroupName })
      .from(groupManagerGroups)
      .innerJoin(groups, eq(groupManagerGroups.groupId, groups.id))
      .where(eq(groupManagerGroups.managerUserId, userId))
      .orderBy(asc(localizedGroupName));
  }

  async findManagedGroupIds(userId: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({ groupId: groupManagerGroups.groupId })
      .from(groupManagerGroups)
      .where(eq(groupManagerGroups.managerUserId, userId));
  }

  async findTenantGroupIds(
    tenantId: UUIDType,
    groupIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (!groupIds.length) return [];

    return dbInstance
      .select({ id: groups.id })
      .from(groups)
      .where(and(eq(groups.tenantId, tenantId), inArray(groups.id, groupIds)));
  }

  async deleteManagedGroupAssignments(userId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance.delete(groupManagerGroups).where(eq(groupManagerGroups.managerUserId, userId));
  }

  async insertManagedGroupAssignments(
    userId: UUIDType,
    tenantId: UUIDType,
    groupIds: UUIDType[],
    dbInstance: DatabasePg = this.db,
  ) {
    if (!groupIds.length) return;

    await dbInstance
      .insert(groupManagerGroups)
      .values(groupIds.map((groupId) => ({ managerUserId: userId, groupId, tenantId })));
  }
}
