import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  AUTOMATION_EVENT_KINDS,
  DIRECTORY_SYNC_CHANGE_SOURCE,
  DIRECTORY_SYNC_ERROR_KEYS,
  OnboardingPages,
  PERMISSIONS,
  SESSION_REVOCATION_SOCKET,
  SYSTEM_ROLE_SLUGS,
  type PermissionKey,
  type SupportedLanguages,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import * as bcrypt from "bcryptjs";
import { isEqual } from "lodash";
import { match } from "ts-pattern";

import { CORS_ORIGIN } from "src/auth/consts";
import { CreatePasswordService } from "src/auth/create-password.service";
import { NotificationAccountActionService } from "src/automation-execution/services/notification-account-action.service";
import { createUserNotificationEvent } from "src/automation-execution/utils/create-user-notification-event";
import hashPassword from "src/common/helpers/hashPassword";
import { DEFAULT_PAGE_SIZE } from "src/common/pagination";
import { hasPermission } from "src/common/permissions/permission.utils";
import { CourseService } from "src/courses/course.service";
import { ArchiveUsersEvent, CreateUserEvent, DeleteUserEvent, UpdateUserEvent } from "src/events";
import { FileService } from "src/file/file.service";
import { IMAGE_QUALITY } from "src/file/image-variants/image-variant.constants";
import { GroupService } from "src/group/group.service";
import { BULK_ASSIGN_USERS_TO_GROUPS_SOURCES } from "src/group/types/group-membership-assignment.types";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { SessionRevocationService } from "src/redis";
import { SettingsService } from "src/settings/settings.service";
import { StatisticsService } from "src/statistics/statistics.service";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { UserAccountRepository } from "src/user/repositories/user-account.repository";
import { UserCourseStatisticsRepository } from "src/user/repositories/user-course-statistics.repository";
import { UserDirectoryManagementRepository } from "src/user/repositories/user-directory-management.repository";
import { UserGroupAssignmentRepository } from "src/user/repositories/user-group-assignment.repository";
import { UserNotificationRecipientRepository } from "src/user/repositories/user-notification-recipient.repository";
import { UserRepository } from "src/user/repositories/user.repository";
import { UserAccessService } from "src/user/services/user-access.service";
import { UserLimitService } from "src/user/services/user-limit.service";
import { ROLE_ASSIGNMENT_MODES } from "src/user/types/user-role.types";
import {
  USER_CREATION_FLOW_TYPE,
  type CreateUserContext,
  type CreateUserCoreResult,
  type UpdateUserOptions,
} from "src/user/user.types";
import { buildAnonymizedUserIdentity } from "src/user/utils/deleted-user.utils";
import { haveSameDistinctValues } from "src/user/utils/set-equality.utils";
import { WsGateway } from "src/websocket/websocket.gateway";

import { UserSortFields, type UsersQuery } from "./schemas/userQuery";
import { USER_LONG_INACTIVITY_DAYS, USER_SHORT_INACTIVITY_DAYS } from "./user.constants";

import type {
  UpdateUserProfileBody,
  UpsertUserDetailsBody,
  BulkAssignUserGroups,
  UpdateUserBody,
  BulkUpdateUsersRolesBody,
} from "./schemas/updateUser.schema";
import type { UserDetailsResponse } from "./schemas/user.schema";
import type { UserActivityLogSnapshot } from "src/activity-logs/types";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { ImageQuality } from "src/file/image-variants/image-variant.types";
import type { LocalizedGroup } from "src/group/group.types";
import type { users } from "src/storage/schema";
import type { ChangePasswordBody } from "src/user/schemas/changePassword.schema";
import type { CreateUserBody } from "src/user/schemas/createUser.schema";
import type { AdminOverdueCourseNotificationRecipient } from "src/user/types/admin-overdue-course-notification-recipient.type";
import type { CreateUserSettingsResolution } from "src/user/types/create-user-settings-resolution.type";

@Injectable()
export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly userAccountRepository: UserAccountRepository,
    private readonly userGroupAssignmentRepository: UserGroupAssignmentRepository,
    private readonly userCourseStatisticsRepository: UserCourseStatisticsRepository,
    private readonly userNotificationRecipientRepository: UserNotificationRecipientRepository,
    private readonly userDirectoryManagementRepository: UserDirectoryManagementRepository,
    private readonly userAccessService: UserAccessService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly outboxPublisher: OutboxPublisher,
    private readonly fileService: FileService,
    private readonly createPasswordService: CreatePasswordService,
    private readonly settingsService: SettingsService,
    private readonly groupService: GroupService,
    private readonly statisticsService: StatisticsService,
    private readonly sessionRevocationService: SessionRevocationService,
    private readonly wsGateway: WsGateway,
    @Inject(forwardRef(() => CourseService)) private readonly courseService: CourseService,
    private readonly notificationAccountActionService: NotificationAccountActionService,
    private readonly userLimitService: UserLimitService,
  ) {}

  public async getUsers(query: UsersQuery = {}) {
    const {
      sort = UserSortFields.firstName,
      page = 1,
      perPage = DEFAULT_PAGE_SIZE,
      filters = {},
    } = query;

    const usersPage = await this.userRepository.findUsersPage({ filters, sort, page, perPage });

    const usersWithProfilePictures = await Promise.all(
      usersPage.map(async ({ avatarReference, ...user }) => ({
        ...user,
        roleSlugs: this.userAccessService.sortRoleSlugs(user.roleSlugs),
        profilePictureUrl: await this.getUsersProfilePictureUrl(avatarReference),
      })),
    );

    const totalItems = await this.userRepository.countUsers(filters);

    return {
      data: usersWithProfilePictures,
      pagination: { totalItems, page, perPage },
    };
  }

  public async getRoles(tenantId: UUIDType) {
    return this.userAccessService.getAssignableRoles(tenantId);
  }

  public async getUserById(id: UUIDType, db?: DatabasePg, language?: SupportedLanguages) {
    const user = await this.userRepository.findUserWithGroupsById(id, language, db);

    if (!user) {
      throw new NotFoundException("adminUserView.error.userNotFound");
    }

    const { avatarReference, ...userWithoutAvatar } = user;
    const { roleSlugs } = await this.userAccessService.getUserAccess(user.id, db);

    return {
      ...userWithoutAvatar,
      profilePictureUrl: await this.getUsersProfilePictureUrl(avatarReference),
      roleSlugs,
    };
  }

  public async getUserByEmail(email: string) {
    return this.userRepository.findActiveUserByEmail(email);
  }

  /**
   * Anonymous visitors see no contact details. Signed-in users see a profile only when it is
   * their own, they manage users, it is public (admins and content creators), or — for group
   * managers — its owner authored a course in their scope.
   */
  public async getUserDetails(
    userId: UUIDType,
    currentUser: CurrentUserType | null,
  ): Promise<UserDetailsResponse> {
    const profile = await this.userRepository.findUserProfile(userId, Boolean(currentUser));

    if (!profile) throw new NotFoundException("common.toast.notFound");

    const canViewContactDetails = currentUser
      ? await this.authorizeUserDetailsView(userId, currentUser)
      : false;

    const { avatarReference, ...user } = profile;

    return {
      ...user,
      contactEmail: canViewContactDetails ? user.contactEmail : null,
      contactPhone: canViewContactDetails ? user.contactPhone : null,
      profilePictureUrl: await this.getUsersProfilePictureUrl(avatarReference),
    };
  }

  public async updateUser(
    id: UUIDType,
    data: UpdateUserBody,
    actor?: CurrentUserType,
    options: UpdateUserOptions = {},
  ) {
    const isDirectorySyncChange = options.source === DIRECTORY_SYNC_CHANGE_SOURCE;

    const existingUser = await this.userRepository.findActiveUserById(id);

    if (!existingUser) {
      throw new NotFoundException("User not found");
    }

    const currentAccess = await this.userAccessService.getUserAccess(id);
    const nextRoleSlugs = data.roleSlugs ?? currentAccess.roleSlugs;
    const currentManagedGroupIds = await this.userAccessService.getManagedGroupIds(id);
    const nextManagedGroupIds = nextRoleSlugs.includes(SYSTEM_ROLE_SLUGS.GROUP_MANAGER)
      ? (data.managedGroupIds ?? currentManagedGroupIds)
      : [];

    const rolesChanged = Boolean(
      data.roleSlugs &&
        (await this.userAccessService.haveRoleAssignmentsChanged(id, data.roleSlugs)),
    );
    const managedGroupsChanged = !haveSameDistinctValues(
      currentManagedGroupIds,
      nextManagedGroupIds,
    );
    const accessChanged = rolesChanged || managedGroupsChanged;
    const shouldRefreshCourseAuthorMetadata =
      data.firstName !== undefined || data.lastName !== undefined;

    const updatedUser = await this.tenantDbRunnerService.transactionWithHandle(async (trx) => {
      const previousSnapshot = actor ? await this.buildUserActivitySnapshot(id, trx) : null;

      const { groups, managedGroupIds: _managedGroupIds, roleSlugs, ...userData } = data;

      const hasUserDataToUpdate = Object.keys(userData).length > 0;
      const updatedUserRow = hasUserDataToUpdate
        ? await this.userRepository.updateUser(id, userData, trx)
        : existingUser;
      const archiveStateChanged = existingUser.archived !== updatedUserRow.archived;

      if (existingUser.archived && !updatedUserRow.archived) {
        await this.userLimitService.enforceTenantUserLimit(updatedUserRow.tenantId, trx);
      }

      if (!existingUser.archived && updatedUserRow.archived) {
        await this.userLimitService.syncTenantUserCapacityAlert(updatedUserRow.tenantId, trx);
      }

      if (archiveStateChanged && !isDirectorySyncChange) {
        await this.userDirectoryManagementRepository.clearArchivedByDirectorySync([id], trx);
      }

      const { avatarReference, ...userWithoutAvatar } = updatedUserRow;
      const usersProfilePictureUrl = await this.getUsersProfilePictureUrl(avatarReference);

      if (groups !== undefined) {
        await this.groupService.setUserGroups(groups ?? [], id, { actor, db: trx });
      }

      if (roleSlugs !== undefined) {
        await this.userAccessService.assignRoles(
          { userId: id, tenantId: existingUser.tenantId },
          roleSlugs,
          ROLE_ASSIGNMENT_MODES.REPLACE_EXISTING,
          trx,
        );
      }

      if (actor && rolesChanged && !isDirectorySyncChange) {
        await this.userDirectoryManagementRepository.markRolesOverridden([id], trx);
      }

      if (data.managedGroupIds !== undefined || managedGroupsChanged) {
        await this.userAccessService.replaceManagedGroups(
          { userId: id, tenantId: existingUser.tenantId },
          nextManagedGroupIds,
          trx,
        );
      }

      if (rolesChanged || archiveStateChanged) {
        await this.assertActiveAdminRemains(trx);
      }

      const updatedSnapshot = actor ? await this.buildUserActivitySnapshot(id, trx) : null;

      const shouldPublishEvent =
        actor && previousSnapshot && updatedSnapshot && !isEqual(previousSnapshot, updatedSnapshot);

      if (shouldPublishEvent) {
        await this.outboxPublisher.publish(
          new UpdateUserEvent({
            userId: id,
            actor,
            previousUserData: previousSnapshot,
            updatedUserData: updatedSnapshot,
            source: options.source,
          }),
          trx,
        );
      }

      const updatedGroups = updatedSnapshot?.groups ?? (await this.getMemberGroups(id, trx));

      return {
        ...userWithoutAvatar,
        profilePictureUrl: usersProfilePictureUrl,
        groups: updatedGroups,
      };
    });

    if (accessChanged) await this.expireAccessTokensAndNotifyUsers([id]);
    if (shouldRefreshCourseAuthorMetadata) await this.courseService.refreshAuthorMetadata(id);

    return updatedUser;
  }

  async upsertUserDetails(userId: UUIDType, data: UpsertUserDetailsBody) {
    const existingUser = await this.userRepository.findActiveUserById(userId);

    if (!existingUser) {
      throw new NotFoundException("User not found");
    }

    const updatedUserDetails = await this.userAccountRepository.upsertUserDetails({
      userId,
      ...data,
    });

    await this.courseService.refreshAuthorMetadata(userId);

    return updatedUserDetails;
  }

  async updateUserProfile(
    id: UUIDType,
    data: UpdateUserProfileBody,
    userAvatar?: Express.Multer.File,
  ) {
    const existingUser = await this.userRepository.findActiveUserById(id);

    if (!existingUser) {
      throw new NotFoundException("User not found");
    }

    if (!data && !userAvatar) {
      throw new NotFoundException("No data provided for user profile update");
    }

    if (userAvatar) {
      const { fileKey } = await this.fileService.uploadFile(
        userAvatar,
        "user-avatars",
        existingUser.tenantId,
      );
      data.userAvatar = fileKey;
    }

    const userUpdates = {
      ...(data.firstName && { firstName: data.firstName }),
      ...(data.lastName && { lastName: data.lastName }),
      ...((data.userAvatar || data.userAvatar === null) && {
        avatarReference: data.userAvatar,
      }),
    };

    const userDetailsUpdates = {
      ...(data.description && { description: data.description }),
      ...(data.contactEmail && { contactEmail: data.contactEmail }),
      ...(data.contactPhone && { contactPhoneNumber: data.contactPhone }),
      ...(data.jobTitle && { jobTitle: data.jobTitle }),
    };

    await this.tenantDbRunnerService.transactionWithHandle(async (trx) => {
      if (Object.keys(userUpdates).length > 0) {
        await this.userRepository.updateUser(id, userUpdates, trx);
      }

      if (Object.keys(userDetailsUpdates).length > 0) {
        await this.userAccountRepository.updateUserDetails(id, userDetailsUpdates, trx);
      }
    });

    await this.courseService.refreshAuthorMetadata(id);
  }

  async changePassword(id: UUIDType, data: ChangePasswordBody) {
    const existingUser = await this.userRepository.findActiveUserById(id);

    const { oldPassword, newPassword, confirmPassword } = data;

    if (newPassword !== confirmPassword) {
      throw new BadRequestException("changePasswordView.validation.passwordsDontMatch");
    }

    if (!existingUser) {
      throw new NotFoundException("User not found");
    }

    const userCredentials = await this.userAccountRepository.findCredentialByUserId(id);

    if (!userCredentials) {
      return await this.createPasswordService.createUserPassword(id, newPassword);
    }

    if (!oldPassword) {
      throw new BadRequestException("changePasswordView.validation.oldPassword");
    }

    const isOldPasswordValid = await bcrypt.compare(oldPassword, userCredentials.password);

    if (!isOldPasswordValid) {
      throw new UnauthorizedException("Invalid old password");
    }

    await this.userAccountRepository.updatePassword(id, await hashPassword(newPassword));
  }

  async getPasswordStatus(id: UUIDType) {
    const userCredentials = await this.userAccountRepository.findCredentialIdByUserId(id);

    return { hasPassword: Boolean(userCredentials) };
  }

  async resetPassword(id: UUIDType, newPassword: string) {
    const existingUser = await this.userRepository.findActiveUserById(id);

    if (!existingUser) {
      throw new NotFoundException("User not found");
    }

    const userCredentials = await this.userAccountRepository.findCredentialByUserId(id);

    if (!userCredentials) {
      return await this.createPasswordService.createUserPassword(id, newPassword);
    }

    await this.userAccountRepository.updatePassword(id, await hashPassword(newPassword));
  }

  public async deleteUser(actor: CurrentUserType, id: UUIDType) {
    if (id === actor.userId) {
      throw new BadRequestException("You cannot delete your own account");
    }

    const [deletedUser] = await this.softDeleteStudents(actor, [id]);

    return deletedUser;
  }

  public async deleteBulkUsers(actor: CurrentUserType, ids: UUIDType[]) {
    if (ids.includes(actor.userId)) {
      throw new BadRequestException("You cannot delete yourself");
    }

    await this.softDeleteStudents(actor, ids);
  }

  public async createUser(
    data: CreateUserBody,
    dbInstance?: DatabasePg,
    context: CreateUserContext = { flowType: USER_CREATION_FLOW_TYPE.PASSWORD_REMINDER },
  ) {
    const createUser = async (trx: DatabasePg) => {
      await this.assertUserEmailAvailable(data.email, trx);

      const { createdUser, newUsersLanguage } = await this.createUserCore(trx, data, context);
      if (context.flowType === USER_CREATION_FLOW_TYPE.REGISTRATION) return createdUser;
      if (context.flowType === USER_CREATION_FLOW_TYPE.DIRECTORY_SYNC) {
        await this.outboxPublisher.publish(
          new CreateUserEvent({
            userId: createdUser.id,
            actor: context.creator,
            createdUserData: await this.buildUserActivitySnapshot(createdUser.id, trx),
            source: DIRECTORY_SYNC_CHANGE_SOURCE,
          }),
          trx,
        );

        if (!context.sendWelcomeEmail) return createdUser;
      }
      if (context.flowType === USER_CREATION_FLOW_TYPE.ADMIN) {
        await this.outboxPublisher.publish(
          new CreateUserEvent({
            userId: createdUser.id,
            actor: context.creator,
            createdUserData: await this.buildUserActivitySnapshot(createdUser.id, trx),
          }),
          trx,
        );
      }
      await this.publishAccountSetupNotification(createdUser, newUsersLanguage, context, trx);

      return createdUser;
    };

    if (dbInstance) return await createUser(dbInstance);

    return await this.tenantDbRunnerService.transactionWithHandle(createUser);
  }

  public getUsersProfilePictureUrl = async (
    avatarReference: string | null,
    options: { quality?: ImageQuality } = { quality: IMAGE_QUALITY.XXS },
  ) => {
    if (!avatarReference) return null;
    return await this.fileService.getFileUrl(avatarReference, options);
  };

  public async getAdminsToNotifyAboutNewUser(emailToExclude: string) {
    return this.userNotificationRecipientRepository.findAdminsNotifiedAboutNewUsers(emailToExclude);
  }

  public async getStudentEmailsByIds(studentIds: UUIDType[]) {
    return this.userNotificationRecipientRepository.findStudentEmailsByIds(studentIds);
  }

  async bulkAssignUsersToGroup(data: BulkAssignUserGroups, actor?: CurrentUserType) {
    if (!actor) throw new BadRequestException("common.toast.somethingWentWrong");

    await this.groupService.changeUsersGroups(
      data.map(({ userId, groups }) => ({ userId, groupIds: groups })),
      {
        actor,
        source: BULK_ASSIGN_USERS_TO_GROUPS_SOURCES.BULK_EDIT,
      },
    );
  }

  public async getAdminsWithSettings() {
    return this.userNotificationRecipientRepository.findAdminsWithSettings();
  }

  public async bulkArchiveUsers(userIds: UUIDType[]) {
    const usersToArchive = await this.userRepository.findUnarchivedActiveUserIds(userIds);

    if (!usersToArchive.length) throw new NotFoundException("No users found to archive");

    const usersToArchiveIds = usersToArchive.map(({ id }) => id);

    const archivedUsers = await this.tenantDbRunnerService.transactionWithHandle(async (trx) => {
      const archivedUserRows = await this.userRepository.archiveUsers(usersToArchiveIds, trx);

      await this.userDirectoryManagementRepository.clearArchivedByDirectorySync(
        usersToArchiveIds,
        trx,
      );
      await this.assertActiveAdminRemains(trx);

      await this.userLimitService.syncTenantUserCapacityAlert(archivedUserRows[0].tenantId, trx);

      return archivedUserRows;
    });

    await this.outboxPublisher.publish(new ArchiveUsersEvent(usersToArchiveIds));

    return {
      archivedUsersCount: archivedUsers.length,
      usersAlreadyArchivedCount: userIds.length - usersToArchive.length,
    };
  }

  public async getAdminsToNotifyAboutFinishedCourse(): Promise<
    { email: string; id: string; tenantId: string }[]
  > {
    return this.userNotificationRecipientRepository.findAdminsNotifiedAboutFinishedCourses();
  }

  public async getAdminsToNotifyAboutOverdueCourse(): Promise<
    AdminOverdueCourseNotificationRecipient[]
  > {
    return this.userNotificationRecipientRepository.findAdminsNotifiedAboutOverdueCourses();
  }

  async checkUsersInactivity() {
    const shortInactivity = await this.statisticsService.getInactiveStudents(
      USER_SHORT_INACTIVITY_DAYS,
    );

    const longInactivity =
      await this.statisticsService.getInactiveStudents(USER_LONG_INACTIVITY_DAYS);

    return { shortInactivity, longInactivity };
  }

  async getAllOnboardingStatus(userId: UUIDType) {
    return this.userAccountRepository.findOnboarding(userId);
  }

  async markOnboardingPageAsCompleted(userId: UUIDType, page: OnboardingPages) {
    const existingOnboarding = await this.userAccountRepository.findOnboarding(userId);

    if (existingOnboarding) {
      return this.userAccountRepository.updateOnboardingPages(userId, { [page]: true });
    }

    const newUserOnboarding = await this.userAccountRepository.insertOnboardingWithCompletedPage(
      userId,
      page,
    );

    if (!newUserOnboarding) {
      throw new Error("Failed to mark onboarding as completed");
    }

    return newUserOnboarding;
  }

  async resetOnboardingForUser(userId: UUIDType) {
    const pendingPages = Object.fromEntries(
      Object.values(OnboardingPages).map((page) => [page, false]),
    );

    return this.userAccountRepository.updateOnboardingPages(userId, pendingPages);
  }

  async updateUsersRoles(data: BulkUpdateUsersRolesBody, currentUser: CurrentUserType) {
    if (data.userIds.includes(currentUser.userId)) {
      throw new BadRequestException("adminUsersView.toast.cannotUpdateOwnRole");
    }

    if (!data.userIds.length) {
      throw new BadRequestException("adminUsersView.toast.noUserSelected");
    }

    const usersToUpdate = await this.userRepository.findActiveUsersByIds(data.userIds);

    if (usersToUpdate.length !== data.userIds.length) {
      throw new BadRequestException("adminUsersView.toast.noUserSelected");
    }

    const usersWithChangedRoles = await Promise.all(
      usersToUpdate.map(async (user) => {
        const hasChanged = await this.userAccessService.haveRoleAssignmentsChanged(
          user.id,
          data.roleSlugs,
        );
        return hasChanged ? user.id : null;
      }),
    );
    const changedUserIds = usersWithChangedRoles.filter((userId): userId is UUIDType =>
      Boolean(userId),
    );

    await this.tenantDbRunnerService.transactionWithHandle(async (trx) => {
      const permissions = await this.userAccessService.getPermissionsForRoleSlugs(
        data.roleSlugs,
        usersToUpdate[0].tenantId,
        trx,
      );

      const canReadManagedGroupResults = hasPermission(
        permissions,
        PERMISSIONS.MANAGED_GROUP_RESULTS_READ,
      );

      await this.userDirectoryManagementRepository.markRolesOverridden(changedUserIds, trx);

      const previousSnapshots = await this.buildUserActivitySnapshotsById(changedUserIds, trx);

      await Promise.all(
        usersToUpdate.map(async (user) => {
          const userScope = { userId: user.id, tenantId: user.tenantId };

          await this.userAccessService.assignRoles(
            userScope,
            data.roleSlugs,
            ROLE_ASSIGNMENT_MODES.REPLACE_EXISTING,
            trx,
          );

          if (!canReadManagedGroupResults) {
            await this.userAccessService.replaceManagedGroups(userScope, [], trx);
          }
        }),
      );

      await this.assertActiveAdminRemains(trx);

      for (const userId of changedUserIds) {
        await this.outboxPublisher.publish(
          new UpdateUserEvent({
            userId,
            actor: currentUser,
            previousUserData: previousSnapshots.get(userId) ?? null,
            updatedUserData: await this.buildUserActivitySnapshot(userId, trx),
          }),
          trx,
        );
      }
    });

    if (changedUserIds.length) await this.expireAccessTokensAndNotifyUsers(changedUserIds);
  }

  public async assertTrainerRoleAvailable(tenantId: UUIDType, roleSlugs: string[]): Promise<void> {
    return this.userAccessService.assertTrainerRoleAvailable(tenantId, roleSlugs);
  }

  public async ensureSystemRolesForTenant(tenantId: UUIDType, dbInstance?: DatabasePg) {
    return this.userAccessService.ensureSystemRolesForTenant(tenantId, dbInstance);
  }

  public async getPermissionsForRoleSlugs(
    roleSlugs: string[],
    tenantId: UUIDType,
    dbInstance?: DatabasePg,
  ): Promise<PermissionKey[]> {
    return this.userAccessService.getPermissionsForRoleSlugs(roleSlugs, tenantId, dbInstance);
  }

  /** Throws when the viewer may not see the profile; otherwise tells whether they may see its contact details. */
  private async authorizeUserDetailsView(userId: UUIDType, currentUser: CurrentUserType) {
    const canViewSelf = userId === currentUser.userId;
    const canManageUsers = hasPermission(currentUser.permissions, PERMISSIONS.USER_MANAGE);
    const isGroupManager = hasPermission(
      currentUser.permissions,
      PERMISSIONS.MANAGED_GROUP_RESULTS_READ,
    );
    const { roleSlugs: targetRoleSlugs } = await this.userAccessService.getUserAccess(userId);
    const targetIsAdmin = targetRoleSlugs.includes(SYSTEM_ROLE_SLUGS.ADMIN);
    const targetHasPublicProfile =
      targetIsAdmin || targetRoleSlugs.includes(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

    const managedCourseByAuthor = isGroupManager
      ? await this.userRepository.findCourseAuthoredInManagerScope(userId, currentUser)
      : undefined;

    const canView =
      canViewSelf ||
      canManageUsers ||
      (!isGroupManager && targetHasPublicProfile) ||
      Boolean(managedCourseByAuthor);

    if (!canView) throw new ForbiddenException("common.toast.noAccess");

    return canViewSelf || canManageUsers || targetIsAdmin;
  }

  /** Synced users cannot be deleted, and only students can: everyone else keeps their history. */
  private async softDeleteStudents(actor: CurrentUserType, userIds: UUIDType[]) {
    await this.assertUsersNotSyncedFromDirectory(userIds);

    const students = await this.userRepository.findActiveStudentIds(userIds);

    if (students.length !== userIds.length) {
      throw new BadRequestException("You can only delete students");
    }

    const snapshots = await Promise.all(
      userIds.map((userId) => this.buildUserActivitySnapshot(userId)),
    );

    return this.tenantDbRunnerService.transactionWithHandle(async (trx) => {
      const deletedUsers = [];

      for (const userId of userIds) {
        await this.removeStudentFromCourseStatistics(userId, trx);
        deletedUsers.push(
          await this.userRepository.softDeleteUser(
            userId,
            buildAnonymizedUserIdentity(userId),
            trx,
          ),
        );
      }

      await this.userLimitService.syncTenantUserCapacityAlert(actor.tenantId, trx);

      for (const [index, snapshot] of snapshots.entries()) {
        if (!snapshot) continue;

        await this.outboxPublisher.publish(
          new DeleteUserEvent({ userId: userIds[index], actor, deletedUserData: snapshot }),
          trx,
        );
      }

      return deletedUsers;
    });
  }

  private async removeStudentFromCourseStatistics(studentId: UUIDType, trx: DatabasePg) {
    const enrollments = await this.userCourseStatisticsRepository.findStudentEnrollmentStatistics(
      studentId,
      trx,
    );

    for (const enrollment of enrollments) {
      await this.userCourseStatisticsRepository.removeEnrollmentFromCourseSummary(enrollment, trx);
    }
  }

  private async publishAccountSetupNotification(
    createdUser: typeof users.$inferSelect,
    language: SupportedLanguages,
    context: CreateUserContext,
    transaction: DatabasePg,
  ): Promise<void> {
    const tenantHost = await this.userRepository.findTenantHost(createdUser.tenantId, transaction);
    const origin = context.flowType === USER_CREATION_FLOW_TYPE.INVITE ? context.origin : undefined;
    const accountActionIntentId =
      await this.notificationAccountActionService.createNotificationAccountActionIntent(
        {
          userId: createdUser.id,
          kind: "create_password",
          applicationOrigin: (origin || tenantHost || CORS_ORIGIN).replace(/\/$/, ""),
          tokenTtlMs: 365 * 86400000,
          usesCalendarYearExpiry: true,
          reminderCount: 0,
        },
        transaction,
      );
    const invitedBy = await this.resolveInviterName(context, transaction);
    const kind =
      context.flowType === USER_CREATION_FLOW_TYPE.PASSWORD_REMINDER
        ? AUTOMATION_EVENT_KINDS.PASSWORD_REMINDER
        : AUTOMATION_EVENT_KINDS.USER_INVITE;
    await this.outboxPublisher.publish(
      createUserNotificationEvent({
        kind,
        user: createdUser,
        language,
        eventFields: {
          invitedByUserName: invitedBy,
          invited_by_user_name: invitedBy,
        },
        accountActionIntentId,
      }),
      transaction,
    );
  }

  private async resolveInviterName(context: CreateUserContext, transaction: DatabasePg) {
    return match(context)
      .with({ flowType: USER_CREATION_FLOW_TYPE.INVITE }, ({ invitedByUserName }) =>
        Promise.resolve(invitedByUserName ?? "Admin"),
      )
      .with({ flowType: USER_CREATION_FLOW_TYPE.ADMIN }, async ({ creator }) => {
        const creatingAdmin = await this.getUserById(creator.userId, transaction);

        return `${creatingAdmin.firstName} ${creatingAdmin.lastName}`.trim() || "Admin";
      })
      .otherwise(() => Promise.resolve("Admin"));
  }

  private async assertUserEmailAvailable(email: string, dbInstance: DatabasePg) {
    const existingUser = await this.userRepository.findUserIdByEmail(email, dbInstance);

    if (existingUser) throw new ConflictException("registerView.toast.userAlreadyExists");
  }

  private async createUserCore(
    trx: DatabasePg,
    data: CreateUserBody,
    context: CreateUserContext,
  ): Promise<CreateUserCoreResult> {
    const { roleSlugs, managedGroupIds = [], ...userData } = data;
    const createdUser = await this.userRepository.insertUser(userData, trx);

    if (!createdUser) throw new InternalServerErrorException("common.toast.somethingWentWrong");

    const userScope = { userId: createdUser.id, tenantId: createdUser.tenantId };

    await this.userLimitService.enforceTenantUserLimit(createdUser.tenantId, trx);

    await this.userAccessService.assignRoles(
      userScope,
      roleSlugs,
      ROLE_ASSIGNMENT_MODES.ADD_TO_NEW_USER,
      trx,
    );

    const permissions = await this.userAccessService.getPermissionsForRoleSlugs(
      roleSlugs,
      createdUser.tenantId,
      trx,
    );

    if (hasPermission(permissions, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)) {
      await this.userAccessService.replaceManagedGroups(userScope, managedGroupIds, trx);
    }

    await this.userAccountRepository.insertOnboarding(createdUser.id, trx);

    const { newUsersLanguage, settingsOverride } = await this.resolveCreateUserSettings(
      data,
      context,
      trx,
    );

    await this.settingsService.createSettingsIfNotExists(
      createdUser.id,
      roleSlugs,
      settingsOverride,
      trx,
    );

    if (context.flowType === USER_CREATION_FLOW_TYPE.REGISTRATION) {
      await this.userAccountRepository.insertCredential(
        createdUser.id,
        context.hashedPassword,
        trx,
      );

      return { createdUser, newUsersLanguage };
    }

    const canManageContent =
      permissions.includes(PERMISSIONS.COURSE_UPDATE) ||
      permissions.includes(PERMISSIONS.COURSE_UPDATE_OWN);
    const canManageTenant = permissions.includes(PERMISSIONS.TENANT_MANAGE);

    if (canManageContent || canManageTenant) {
      await this.userAccountRepository.insertUserDetails(
        { userId: createdUser.id, contactEmail: createdUser.email },
        trx,
      );
    }

    return { createdUser, newUsersLanguage };
  }

  private async resolveCreateUserSettings(
    data: CreateUserBody,
    context: CreateUserContext,
    trx: DatabasePg,
  ): Promise<CreateUserSettingsResolution> {
    const newUsersLanguage = await match(context)
      .with({ flowType: USER_CREATION_FLOW_TYPE.ADMIN }, async (adminContext) => {
        if (data.language) return data.language;

        const creatorSettings = await this.settingsService.getUserSettings(
          adminContext.creator.userId,
          trx,
        );

        return creatorSettings.language;
      })
      .otherwise(() => data.language ?? SUPPORTED_LANGUAGES.EN);

    const settingsOverride = match(context)
      .with(
        { flowType: USER_CREATION_FLOW_TYPE.ADMIN },
        { flowType: USER_CREATION_FLOW_TYPE.REGISTRATION },
        () => ({ language: newUsersLanguage }),
      )
      .otherwise(() => undefined);

    return { newUsersLanguage, settingsOverride };
  }

  private async buildUserActivitySnapshot(
    userId: UUIDType,
    dbInstance?: DatabasePg,
  ): Promise<UserActivityLogSnapshot | null> {
    const user = await this.userRepository.findActiveUserById(userId, dbInstance);

    if (!user) return null;

    const memberGroups = await this.getMemberGroups(userId, dbInstance);
    const managedGroups = await this.getManagedGroups(userId, dbInstance);
    const { roleSlugs } = await this.userAccessService.getUserAccess(userId, dbInstance);

    return {
      ...user,
      roleSlugs: [...roleSlugs].sort(),
      groups: memberGroups,
      managedGroups,
    };
  }

  private async buildUserActivitySnapshotsById(userIds: UUIDType[], trx: DatabasePg) {
    const snapshots = new Map<UUIDType, UserActivityLogSnapshot | null>();

    for (const userId of userIds) {
      snapshots.set(userId, await this.buildUserActivitySnapshot(userId, trx));
    }

    return snapshots;
  }

  private async getMemberGroups(
    userId: UUIDType,
    dbInstance?: DatabasePg,
  ): Promise<LocalizedGroup[]> {
    const memberGroups = await this.userGroupAssignmentRepository.findMemberGroups(
      userId,
      dbInstance,
    );

    return memberGroups.map(({ id, name }) => ({ id, name: name ?? "" }));
  }

  private async getManagedGroups(
    userId: UUIDType,
    dbInstance?: DatabasePg,
  ): Promise<LocalizedGroup[]> {
    const managedGroups = await this.userGroupAssignmentRepository.findManagedGroups(
      userId,
      dbInstance,
    );

    return managedGroups.map(({ id, name }) => ({ id, name: name ?? "" }));
  }

  /** The tenant must always keep at least one active (not archived) admin. */
  private async assertActiveAdminRemains(trx: DatabasePg) {
    const activeAdminCount = await this.userDirectoryManagementRepository.countActiveAdmins(trx);

    if (activeAdminCount === 0) {
      throw new BadRequestException("adminUsersView.toast.lastActiveAdminRequired");
    }
  }

  /** Synced users leave Mentingo through the directory, which archives them instead. */
  private async assertUsersNotSyncedFromDirectory(userIds: UUIDType[]) {
    const directoryManagedUsers =
      await this.userDirectoryManagementRepository.findDirectoryManagedUserIds(userIds);

    if (directoryManagedUsers.length) {
      throw new BadRequestException(DIRECTORY_SYNC_ERROR_KEYS.DIRECTORY_USER_NOT_DELETABLE);
    }
  }

  /**
   * Old permissions stop working at once, but the users stay signed in: their next refresh mints
   * tokens with the new permissions. Sockets are dropped because they were authorized with the old ones.
   */
  private async expireAccessTokensAndNotifyUsers(userIds: UUIDType[]): Promise<void> {
    await Promise.all(
      userIds.map(async (userId) => {
        await this.sessionRevocationService.rotateUserAccessVersion(userId);
        this.wsGateway.emitToUser(userId, SESSION_REVOCATION_SOCKET.EVENTS.PERMISSIONS_UPDATED, {
          reason: SESSION_REVOCATION_SOCKET.REASONS.ROLES_CHANGED,
          messageKey: SESSION_REVOCATION_SOCKET.MESSAGE_KEYS.PERMISSIONS_UPDATED,
        });
        this.wsGateway.disconnectUser(userId);
      }),
    );
  }
}
