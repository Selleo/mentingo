import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  SYSTEM_ROLE_PERMISSIONS,
  SYSTEM_ROLE_SLUGS,
  SYSTEM_RULE_SET_SLUGS,
  type PermissionKey,
} from "@repo/shared";
import { match } from "ts-pattern";

import { SettingsService } from "src/settings/settings.service";
import { UserGroupAssignmentRepository } from "src/user/repositories/user-group-assignment.repository";
import { UserRoleRepository } from "src/user/repositories/user-role.repository";
import {
  ROLE_ASSIGNMENT_MODES,
  type RoleAssignmentMode,
  type UserAccess,
} from "src/user/types/user-role.types";
import { SYSTEM_ROLE_DISPLAY_NAMES, SYSTEM_ROLE_PRIORITY } from "src/user/user.constants";
import { haveSameDistinctValues } from "src/user/utils/set-equality.utils";

import type { DatabasePg, UUIDType } from "src/common";

/** Roles, the permissions they grant, and the groups a group manager oversees. */
@Injectable()
export class UserAccessService {
  constructor(
    private readonly userRoleRepository: UserRoleRepository,
    private readonly userGroupAssignmentRepository: UserGroupAssignmentRepository,
    private readonly settingsService: SettingsService,
  ) {}

  /** The trainer role is offered only while the tenant has live training enabled. */
  async getAssignableRoles(tenantId: UUIDType) {
    const isLiveTrainingEnabled =
      await this.settingsService.isLiveTrainingEnabledForTenant(tenantId);

    return this.userRoleRepository.findTenantRoles(
      tenantId,
      isLiveTrainingEnabled ? [] : [SYSTEM_ROLE_SLUGS.TRAINER],
    );
  }

  /** Creates or repairs every system role and its default permissions. Safe to run repeatedly. */
  async ensureSystemRolesForTenant(tenantId: UUIDType, dbInstance?: DatabasePg) {
    for (const roleSlug of Object.values(SYSTEM_ROLE_SLUGS)) {
      const roleName = SYSTEM_ROLE_DISPLAY_NAMES[roleSlug];

      const role = await this.userRoleRepository.upsertSystemRole(
        { tenantId, name: roleName, slug: roleSlug },
        dbInstance,
      );
      const ruleSet = await this.userRoleRepository.upsertSystemRuleSet(
        { tenantId, name: `${roleName} Default`, slug: SYSTEM_RULE_SET_SLUGS[roleSlug] },
        dbInstance,
      );

      await this.userRoleRepository.linkRoleToRuleSet(
        { tenantId, roleId: role.id, ruleSetId: ruleSet.id },
        dbInstance,
      );
      await this.userRoleRepository.deleteRuleSetPermissions(tenantId, ruleSet.id, dbInstance);
      await this.userRoleRepository.insertRuleSetPermissions(
        tenantId,
        ruleSet.id,
        SYSTEM_ROLE_PERMISSIONS[roleSlug],
        dbInstance,
      );
    }
  }

  async getPermissionsForRoleSlugs(
    roleSlugs: string[],
    tenantId: UUIDType,
    dbInstance?: DatabasePg,
  ): Promise<PermissionKey[]> {
    const rolePermissions = await this.userRoleRepository.findPermissionsForRoleSlugs(
      [...new Set(roleSlugs)],
      tenantId,
      dbInstance,
    );

    return rolePermissions.map(({ permission }) => permission);
  }

  async getUserAccess(userId: UUIDType, dbInstance?: DatabasePg): Promise<UserAccess> {
    const roleRows = await this.userRoleRepository.findUserRoleSlugs(userId, dbInstance);
    const permissionRows = await this.userRoleRepository.findUserPermissions(userId, dbInstance);

    return {
      roleSlugs: this.sortRoleSlugs([...new Set(roleRows.map(({ roleSlug }) => roleSlug))]),
      permissions: [
        ...new Set(permissionRows.map(({ permission }) => permission as PermissionKey)),
      ],
    };
  }

  sortRoleSlugs(roleSlugs: string[]): string[] {
    return [...roleSlugs].sort((left, right) => {
      const leftPriority = SYSTEM_ROLE_PRIORITY[left] ?? Number.MAX_SAFE_INTEGER;
      const rightPriority = SYSTEM_ROLE_PRIORITY[right] ?? Number.MAX_SAFE_INTEGER;

      if (leftPriority !== rightPriority) return leftPriority - rightPriority;

      return left.localeCompare(right);
    });
  }

  async haveRoleAssignmentsChanged(userId: UUIDType, nextRoleSlugs: string[]) {
    const { roleSlugs: currentRoleSlugs } = await this.getUserAccess(userId);

    return !haveSameDistinctValues(currentRoleSlugs, nextRoleSlugs);
  }

  async assertTrainerRoleAvailable(tenantId: UUIDType, roleSlugs: string[]): Promise<void> {
    if (!roleSlugs.includes(SYSTEM_ROLE_SLUGS.TRAINER)) return;

    const isLiveTrainingEnabled =
      await this.settingsService.isLiveTrainingEnabledForTenant(tenantId);

    if (isLiveTrainingEnabled) return;

    throw new BadRequestException("adminUsersView.toast.trainerRoleRequiresLiveTraining");
  }

  /**
   * Gives the user exactly these roles. A new user has none yet, so their assignments are only
   * added; an existing user's assignments are replaced.
   */
  async assignRoles(
    user: { userId: UUIDType; tenantId: UUIDType },
    roleSlugs: string[],
    mode: RoleAssignmentMode,
    dbInstance?: DatabasePg,
  ): Promise<void> {
    const { userId, tenantId } = user;

    await this.ensureSystemRolesForTenant(tenantId, dbInstance);

    const uniqueRoleSlugs = [...new Set(roleSlugs)];

    if (!uniqueRoleSlugs.length) {
      throw new BadRequestException("adminUsersView.toast.userMustHaveAtLeastOneRole");
    }

    await this.assertTrainerRoleAvailable(tenantId, uniqueRoleSlugs);

    const roles = await this.userRoleRepository.findTenantRolesBySlugs(
      tenantId,
      uniqueRoleSlugs,
      dbInstance,
    );

    if (roles.length !== uniqueRoleSlugs.length) {
      throw new BadRequestException("adminUsersView.toast.invalidRole");
    }

    await match(mode)
      .with(ROLE_ASSIGNMENT_MODES.REPLACE_EXISTING, () =>
        this.userRoleRepository.deleteUserRoleAssignments(userId, dbInstance),
      )
      .with(ROLE_ASSIGNMENT_MODES.ADD_TO_NEW_USER, async () => {})
      .exhaustive();

    await this.userRoleRepository.insertUserRoleAssignments(
      userId,
      tenantId,
      roles.map(({ id }) => id),
      dbInstance,
    );
  }

  async getManagedGroupIds(userId: UUIDType, dbInstance?: DatabasePg): Promise<UUIDType[]> {
    const assignments = await this.userGroupAssignmentRepository.findManagedGroupIds(
      userId,
      dbInstance,
    );

    return assignments.map(({ groupId }) => groupId);
  }

  async replaceManagedGroups(
    user: { userId: UUIDType; tenantId: UUIDType },
    groupIds: UUIDType[],
    dbInstance?: DatabasePg,
  ): Promise<void> {
    const { userId, tenantId } = user;
    const uniqueGroupIds = [...new Set(groupIds)];

    const tenantGroups = await this.userGroupAssignmentRepository.findTenantGroupIds(
      tenantId,
      uniqueGroupIds,
      dbInstance,
    );

    if (tenantGroups.length !== uniqueGroupIds.length) {
      throw new NotFoundException("common.toast.notFound");
    }

    await this.userGroupAssignmentRepository.deleteManagedGroupAssignments(userId, dbInstance);
    await this.userGroupAssignmentRepository.insertManagedGroupAssignments(
      userId,
      tenantId,
      uniqueGroupIds,
      dbInstance,
    );
  }
}
