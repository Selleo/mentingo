import {
  AUTOMATION_EVENT_KINDS,
  DIRECTORY_SYNC_CONNECTION_STATUSES,
  DIRECTORY_SYNC_RUN_STATUSES,
  DIRECTORY_SYNC_RUN_TRIGGERS,
  PERMISSIONS,
  SYSTEM_ROLE_SLUGS,
  type SystemRoleSlug,
} from "@repo/shared";
import { eq, inArray } from "drizzle-orm";
import { match } from "ts-pattern";

import { NotificationEvent } from "src/automation-execution/events/notification-event";
import { CreateUserEvent } from "src/events";
import {
  directorySyncConnections,
  groupUsers,
  permissionRoles,
  permissionUserRoles,
  userExternalIdentities,
  users,
} from "src/storage/schema";

import {
  createDirectorySyncGroupMappingFactory,
  createDirectorySyncRoleMappingFactory,
} from "../../../test/factory/directory-sync.factory";
import { createGroupFactory } from "../../../test/factory/group.factory";
import {
  arrangeDirectorySyncConnection,
  arrangeDirectorySyncRun,
  arrangeLinkedDirectoryAccount,
  buildDirectoryUser,
  createDirectorySyncTestContext,
  findDirectorySyncRun,
  resetDirectorySyncTenant,
  synchronizeDirectoryRun,
  type DirectorySyncConnection,
  type DirectorySyncConnectionAttributes,
  type DirectorySyncTestContext,
} from "../../../test/helpers/directory-sync";
import { assignCustomRoleToUserInTests } from "../../../test/helpers/permission-role-helpers";
import { setTenantUserLimit } from "../../../test/helpers/tenant-user-limit";
import { arrangeUserWithRole, findOutboxPayloads } from "../../../test/helpers/user-management";
import { DirectoryProviderAccessDeniedError } from "../directory-sync.errors";

import {
  ANNA,
  BOB,
  CONNECTION_CREATOR_STATES,
  CONNECTION_HEALTH_CASES,
  CONNECTION_STATES,
  DIRECTORY_RESPONSES,
  FORMER_ADMIN,
  GOOGLE_GROUPS,
  LAST_ADMIN_CHANGES,
  LAST_ADMIN_SAFEGUARD_CASES,
  RUN_ACTORS,
  RUN_CHANGES,
  RUN_SUMMARY_CASES,
  SCHEDULED_RUN_ACTOR_CASES,
  UNMAPPED_GROUP_NAME,
  WELCOME_EMAIL_CASES,
  type ConnectionCreatorState,
  type ConnectionState,
  type DirectoryResponse,
  type LastAdminChange,
  type RunActor,
  type RunChange,
} from "./directory-sync-run-outcomes.scenarios";

import type { UserWithCredentials } from "../../../test/factory/user.factory";
import type { UUIDType } from "src/common";
import type { DirectoryUser } from "src/directory-sync/directory-sync.types";

describe("Directory sync run outcomes (e2e)", () => {
  let context: DirectorySyncTestContext;
  let syncStarter: UserWithCredentials;

  beforeAll(async () => {
    context = await createDirectorySyncTestContext();
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetDirectorySyncTenant(context);
    syncStarter = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN);
  });

  afterEach(async () => {
    await resetDirectorySyncTenant(context);
  });

  describe("run summary", () => {
    it.each(RUN_SUMMARY_CASES)("$title", async ({ change, expectedSummary }) => {
      const connection = await arrangeConnection();
      const directoryUsers = await arrangeRunChange(connection, change);

      const run = await synchronizeDirectory(connection, directoryUsers);

      expect(run).toMatchObject(expectedSummary);
    });

    it("skips a directory user whose email belongs to another synced account", async () => {
      const connection = await arrangeConnection();
      const account = await arrangeLinkedDirectoryAccount(context, connection, ANNA);

      const run = await synchronizeDirectory(connection, [
        buildDirectoryUser({ externalId: "google-user-new-anna", email: ANNA.email }),
      ]);

      expect(run).toMatchObject({
        status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
        createdUsersCount: 0,
        linkedUsersCount: 0,
        archivedUsersCount: 0,
        skippedUsersCount: 1,
      });
      expect(await findAccountsByEmails([ANNA.email])).toEqual([
        { id: account.id, archived: false, externalId: ANNA.externalId },
      ]);
    });

    it("keeps writing the other accounts when one of them cannot be created", async () => {
      const connection = await arrangeConnection();
      await setTenantUserLimit(context, { maxUsers: 2, maxUsersOverflowPercentage: 0 });

      const run = await synchronizeDirectory(connection, [
        buildDirectoryUser(ANNA),
        buildDirectoryUser(BOB),
      ]);

      expect(run).toMatchObject({
        status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
        createdUsersCount: 1,
        skippedUsersCount: 1,
      });
      expect(await findAccountsByEmails([ANNA.email, BOB.email])).toEqual([
        { id: expect.any(String), archived: false, externalId: ANNA.externalId },
      ]);
    });

    it("ignores a run that is no longer queued", async () => {
      const connection = await arrangeConnection();
      const finishedRun = await arrangeDirectorySyncRun(context, connection, {
        status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
      });

      await context.runAsTenant(context.tenantId, () =>
        context.directorySyncService.synchronizeDirectoryForRun(finishedRun.id),
      );

      expect(await findDirectorySyncRun(context, finishedRun.id)).toEqual(finishedRun);
      expect(context.googleWorkspaceDirectory.listDirectoryUsersInScope).not.toHaveBeenCalled();
    });
  });

  describe("connection health", () => {
    it.each(CONNECTION_HEALTH_CASES)(
      "$title",
      async ({ connectionState, directoryResponse, expected }) => {
        const connection = await arrangeConnection(connectionAttributesFor(connectionState));
        arrangeDirectoryResponse(directoryResponse);

        const run = await synchronizeDirectory(connection);

        const storedConnection = await findConnection(connection.id);
        expect({
          runStatus: run?.status,
          connectionStatus: storedConnection.status,
          missingExternalIds: storedConnection.missingExternalIds,
          hasSyncedSuccessfully: Boolean(storedConnection.lastSuccessfulSyncAt),
          directoryWasRead:
            context.googleWorkspaceDirectory.listDirectoryUsersInScope.mock.calls.length > 0,
        }).toEqual(expected);
      },
    );
  });

  describe("last active admin", () => {
    it.each(LAST_ADMIN_SAFEGUARD_CASES)("$title", async ({ lastAdminChange, expected }) => {
      const directoryManager = await arrangeUserManagingDirectoryWithoutAdminRole();
      await archiveUser(syncStarter.id);
      const connection = await arrangeConnection({ createdByUserId: directoryManager.id });
      await arrangeRoleMapping(connection, GOOGLE_GROUPS.ADMINS, SYSTEM_ROLE_SLUGS.ADMIN);
      const formerAdmin = await arrangeLinkedDirectoryAccount(context, connection, {
        ...FORMER_ADMIN,
        roleSlug: SYSTEM_ROLE_SLUGS.ADMIN,
      });

      const run = await synchronizeDirectory(
        connection,
        directoryUsersAfter(lastAdminChange),
        directoryManager.id,
      );

      expect({
        runStatus: run?.status,
        formerAdmin: {
          archived: (await findAccountsByEmails([FORMER_ADMIN.email]))[0]?.archived,
          roleSlugs: await findRoleSlugs(formerAdmin.id),
        },
      }).toEqual(expected);
    });
  });

  describe("run actor", () => {
    it.each(SCHEDULED_RUN_ACTOR_CASES)(
      "$title",
      async ({ creatorState, otherAdminExists, expected }) => {
        const creator = await arrangeConnectionCreator(creatorState);
        const otherAdmin = otherAdminExists ? syncStarter : null;
        if (!otherAdminExists) await archiveUser(syncStarter.id);
        const connection = await arrangeConnection({ createdByUserId: creator.id });

        const run = await synchronizeDirectory(connection, [buildDirectoryUser(ANNA)], null);

        const creationEvents = await findOutboxPayloads<CreateUserEvent>(context, CreateUserEvent);
        expect({
          runStatus: run?.status,
          actorIds: creationEvents.map(({ userCreationData }) => userCreationData.actor?.userId),
        }).toEqual({
          runStatus: expected.runStatus,
          actorIds: expectedActorIds(expected.actor, creator.id, otherAdmin?.id),
        });
      },
    );
  });

  describe("welcome email", () => {
    it.each(WELCOME_EMAIL_CASES)("$title", async ({ sendWelcomeEmail, expectedInvitedEmails }) => {
      const connection = await arrangeConnection({ sendWelcomeEmail });

      await synchronizeDirectory(connection, [buildDirectoryUser(ANNA)]);

      const notificationEvents = await findOutboxPayloads<NotificationEvent>(
        context,
        NotificationEvent,
      );
      expect(
        notificationEvents
          .filter(
            ({ notificationData }) => notificationData.kind === AUTOMATION_EVENT_KINDS.USER_INVITE,
          )
          .flatMap(({ notificationData }) =>
            notificationData.recipients.map((recipient) => recipient.email),
          ),
      ).toEqual(expectedInvitedEmails);
    });
  });

  describe("group membership", () => {
    it("moves a synced user between mapped groups and keeps the groups an admin added", async () => {
      const connection = await arrangeConnection();
      const account = await arrangeLinkedDirectoryAccount(context, connection, ANNA);
      await arrangeMappedGroup(connection, GOOGLE_GROUPS.SALES, [account.id]);
      const supportGroup = await arrangeMappedGroup(connection, GOOGLE_GROUPS.SUPPORT, []);
      const unmappedGroup = await context.runAsTenant(context.tenantId, () =>
        createGroupFactory(context.db)
          .withMembers([account.id])
          .create({ name: UNMAPPED_GROUP_NAME }),
      );

      const run = await synchronizeDirectory(connection, [
        buildDirectoryUser({ ...ANNA, groupExternalIds: [GOOGLE_GROUPS.SUPPORT] }),
      ]);

      expect(run).toMatchObject({ groupMembershipChangedUsersCount: 1 });
      expect(await findGroupIdsOfUser(account.id)).toEqual(
        [supportGroup.id, unmappedGroup.id].sort(),
      );
    });
  });

  const arrangeConnection = (attributes: DirectorySyncConnectionAttributes = {}) =>
    arrangeDirectorySyncConnection(context, {
      createdByUserId: syncStarter.id,
      ...attributes,
    });

  const arrangeRoleMapping = (
    connection: DirectorySyncConnection,
    externalGroupId: string,
    roleSlug: SystemRoleSlug,
  ) =>
    context.runAsTenant(context.tenantId, () =>
      createDirectorySyncRoleMappingFactory(context.db).create({
        tenantId: context.tenantId,
        connectionId: connection.id,
        externalGroupId,
        roleSlug,
        priority: 0,
      }),
    );

  const arrangeMappedGroup = (
    connection: DirectorySyncConnection,
    externalGroupId: string,
    memberIds: UUIDType[],
  ) =>
    context.runAsTenant(context.tenantId, async () => {
      const group = await createGroupFactory(context.db).withMembers(memberIds).create();
      await createDirectorySyncGroupMappingFactory(context.db).create({
        tenantId: context.tenantId,
        connectionId: connection.id,
        externalGroupId,
        groupId: group.id,
      });

      return group;
    });

  /** Seeds the accounts and mappings for one kind of change; returns what the directory lists. */
  const arrangeRunChange = (
    connection: DirectorySyncConnection,
    change: RunChange,
  ): Promise<DirectoryUser[]> =>
    match(change)
      .with(RUN_CHANGES.CREATE, async () => [buildDirectoryUser(ANNA)])
      .with(RUN_CHANGES.LINK, async () => {
        await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT, { email: ANNA.email });

        return [buildDirectoryUser(ANNA)];
      })
      .with(RUN_CHANGES.ROLE_CHANGE, async () => {
        await arrangeLinkedDirectoryAccount(context, connection, ANNA);
        await arrangeRoleMapping(
          connection,
          GOOGLE_GROUPS.CREATORS,
          SYSTEM_ROLE_SLUGS.CONTENT_CREATOR,
        );

        return [buildDirectoryUser({ ...ANNA, groupExternalIds: [GOOGLE_GROUPS.CREATORS] })];
      })
      .with(RUN_CHANGES.ARCHIVE, async () => {
        await arrangeLinkedDirectoryAccount(context, connection, ANNA);

        return [buildDirectoryUser({ ...ANNA, isSuspended: true })];
      })
      .with(RUN_CHANGES.RESTORE, async () => {
        await arrangeLinkedDirectoryAccount(context, connection, {
          ...ANNA,
          archived: true,
          archivedByDirectorySync: true,
        });

        return [buildDirectoryUser(ANNA)];
      })
      .with(RUN_CHANGES.SUSPENDED_WITHOUT_ACCOUNT, async () => [
        buildDirectoryUser({ ...ANNA, isSuspended: true }),
      ])
      .with(RUN_CHANGES.ARCHIVED_BY_ADMIN, async () => {
        await arrangeLinkedDirectoryAccount(context, connection, { ...ANNA, archived: true });

        return [buildDirectoryUser(ANNA)];
      })
      .with(RUN_CHANGES.GROUP_MEMBERSHIP, async () => {
        await arrangeLinkedDirectoryAccount(context, connection, ANNA);
        await arrangeMappedGroup(connection, GOOGLE_GROUPS.SALES, []);

        return [buildDirectoryUser({ ...ANNA, groupExternalIds: [GOOGLE_GROUPS.SALES] })];
      })
      .exhaustive();

  const connectionAttributesFor = (
    connectionState: ConnectionState,
  ): DirectorySyncConnectionAttributes =>
    match(connectionState)
      .with(CONNECTION_STATES.VERIFIED, () => ({}))
      .with(CONNECTION_STATES.FAILING_WITH_MISSING_GROUP, () => ({
        status: DIRECTORY_SYNC_CONNECTION_STATUSES.FAILING,
        missingExternalIds: [GOOGLE_GROUPS.SALES],
      }))
      .with(CONNECTION_STATES.UNVERIFIED, () => ({
        status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
        directoryCustomerId: null,
      }))
      .exhaustive();

  const arrangeDirectoryResponse = (directoryResponse: DirectoryResponse) => {
    const { listDirectoryUsersInScope } = context.googleWorkspaceDirectory;

    match(directoryResponse)
      .with(DIRECTORY_RESPONSES.USERS, () =>
        listDirectoryUsersInScope.mockResolvedValue([buildDirectoryUser(ANNA)]),
      )
      .with(DIRECTORY_RESPONSES.ACCESS_DENIED, () =>
        listDirectoryUsersInScope.mockRejectedValue(
          new DirectoryProviderAccessDeniedError("Google denied access"),
        ),
      )
      .with(DIRECTORY_RESPONSES.UNEXPECTED_ERROR, () =>
        listDirectoryUsersInScope.mockRejectedValue(new Error("Google Workspace timed out")),
      )
      .exhaustive();
  };

  const directoryUsersAfter = (lastAdminChange: LastAdminChange): DirectoryUser[] =>
    match(lastAdminChange)
      .with(LAST_ADMIN_CHANGES.SUSPEND, () => [
        buildDirectoryUser({ ...FORMER_ADMIN, isSuspended: true }),
      ])
      .with(LAST_ADMIN_CHANGES.DEMOTE, () => [buildDirectoryUser(FORMER_ADMIN)])
      .with(LAST_ADMIN_CHANGES.DEMOTE_WHILE_PROMOTING_ANOTHER, () => [
        buildDirectoryUser(FORMER_ADMIN),
        buildDirectoryUser({ ...ANNA, groupExternalIds: [GOOGLE_GROUPS.ADMINS] }),
      ])
      .exhaustive();

  /** A user who may manage directory sync and users through a custom role, not the admin role. */
  const arrangeUserManagingDirectoryWithoutAdminRole = async () => {
    const user = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);
    await context.runAsTenant(context.tenantId, () =>
      assignCustomRoleToUserInTests(context.db, user.id, context.tenantId, [
        PERMISSIONS.DIRECTORY_SYNC_MANAGE,
        PERMISSIONS.USER_MANAGE,
      ]),
    );

    return user;
  };

  const arrangeConnectionCreator = (creatorState: ConnectionCreatorState) =>
    match(creatorState)
      .with(CONNECTION_CREATOR_STATES.ACTIVE_ADMIN, () =>
        arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN),
      )
      .with(CONNECTION_CREATOR_STATES.ARCHIVED_ADMIN, () =>
        arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN, { archived: true }),
      )
      .with(CONNECTION_CREATOR_STATES.WITHOUT_USER_MANAGEMENT, async () => {
        const user = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);
        await context.runAsTenant(context.tenantId, () =>
          assignCustomRoleToUserInTests(context.db, user.id, context.tenantId, [
            PERMISSIONS.DIRECTORY_SYNC_MANAGE,
          ]),
        );

        return user;
      })
      .exhaustive();

  const expectedActorIds = (
    actor: RunActor,
    creatorId: UUIDType,
    otherAdminId: UUIDType | undefined,
  ) =>
    match(actor)
      .with(RUN_ACTORS.CONNECTION_CREATOR, () => [creatorId])
      .with(RUN_ACTORS.OTHER_ADMIN, () => [otherAdminId])
      .with(RUN_ACTORS.NOBODY, () => [])
      .exhaustive();

  const synchronizeDirectory = (
    connection: DirectorySyncConnection,
    directoryUsers?: DirectoryUser[],
    triggeredByUserId: UUIDType | null = syncStarter.id,
  ) => {
    if (directoryUsers) {
      context.googleWorkspaceDirectory.listDirectoryUsersInScope.mockResolvedValue(directoryUsers);
    }

    return synchronizeDirectoryRun(context, connection, {
      triggeredByUserId,
      trigger: triggeredByUserId
        ? DIRECTORY_SYNC_RUN_TRIGGERS.MANUAL
        : DIRECTORY_SYNC_RUN_TRIGGERS.SCHEDULE,
    });
  };

  const archiveUser = (userId: UUIDType) =>
    context.dbAdmin.update(users).set({ archived: true }).where(eq(users.id, userId));

  const findConnection = async (connectionId: UUIDType) => {
    const [connection] = await context.dbAdmin
      .select()
      .from(directorySyncConnections)
      .where(eq(directorySyncConnections.id, connectionId));

    return connection;
  };

  const findAccountsByEmails = (emails: string[]) =>
    context.dbAdmin
      .select({
        id: users.id,
        archived: users.archived,
        externalId: userExternalIdentities.externalId,
      })
      .from(users)
      .leftJoin(userExternalIdentities, eq(userExternalIdentities.userId, users.id))
      .where(inArray(users.email, emails));

  const findRoleSlugs = async (userId: UUIDType) => {
    const roleRows = await context.dbAdmin
      .select({ slug: permissionRoles.slug })
      .from(permissionUserRoles)
      .innerJoin(permissionRoles, eq(permissionRoles.id, permissionUserRoles.roleId))
      .where(eq(permissionUserRoles.userId, userId));

    return roleRows.map((roleRow) => roleRow.slug).sort();
  };

  const findGroupIdsOfUser = async (userId: UUIDType) => {
    const memberships = await context.dbAdmin
      .select({ groupId: groupUsers.groupId })
      .from(groupUsers)
      .where(eq(groupUsers.userId, userId));

    return memberships.map((membership) => membership.groupId).sort();
  };
});
