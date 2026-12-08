import { faker } from "@faker-js/faker";
import {
  DIRECTORY_SYNC_CONNECTION_STATUSES,
  DIRECTORY_SYNC_ERROR_KEYS,
  DIRECTORY_SYNC_PROVIDERS,
  DIRECTORY_SYNC_RUN_STATUSES,
  DIRECTORY_SYNC_SCOPE_TYPES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
  type SystemRoleSlug,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import {
  directorySyncConnections,
  directorySyncGroupMappings,
  directorySyncRoleMappings,
  groups,
  userExternalIdentities,
  users,
} from "src/storage/schema";

import {
  createDirectorySyncGroupMappingFactory,
  createDirectorySyncRoleMappingFactory,
} from "../../../test/factory/directory-sync.factory";
import { createGroupFactory } from "../../../test/factory/group.factory";
import { createTenantFactory } from "../../../test/factory/tenant.factory";
import {
  arrangeDirectorySyncConnection,
  arrangeDirectorySyncRun,
  arrangeLinkedDirectoryAccount,
  createDirectorySyncTestContext,
  DIRECTORY_CUSTOMER_ID,
  findDirectorySyncRunsForConnection,
  resetDirectorySyncTenant,
  storeGoogleServiceAccountKey,
  type DirectorySyncConnection,
  type DirectorySyncConnectionAttributes,
  type DirectorySyncTestContext,
} from "../../../test/helpers/directory-sync";
import { findPermissionRoleIdInTests } from "../../../test/helpers/permission-role-helpers";
import {
  arrangeSignedInUserWithRole,
  arrangeUserWithRole,
} from "../../../test/helpers/user-management";
import { DirectoryProviderAccessDeniedError } from "../directory-sync.errors";
import { GOOGLE_WORKSPACE_DIRECTORY_SCOPES } from "../providers/google-workspace-directory.constants";

import {
  ADMINISTRATOR_CHANGE_CASES,
  ADMINISTRATOR_EMAIL,
  DIRECTORY_GROUPS,
  DIRECTORY_PICKER_CASES,
  DIRECTORY_SYNC_ENDPOINTS,
  ENDPOINT_WITHOUT_CONNECTION_CASES,
  ENDPOINT_WITHOUT_PERMISSION_CASES,
  EXISTING_GROUP_NAME,
  GROUP_SEARCH_PHRASE,
  INVALID_CONNECTION_SETTINGS,
  INVALID_CONNECTION_SETTINGS_CASES,
  INVALID_GROUP_MAPPINGS,
  INVALID_GROUP_MAPPINGS_CASES,
  INVALID_ROLE_MAPPINGS,
  INVALID_ROLE_MAPPINGS_CASES,
  MAPPED_DIRECTORY_GROUPS,
  ORGANIZATIONAL_UNITS,
  PROVIDER_FAILURES,
  ROLE_RESTORE_WITHOUT_SYNCED_USER_CASES,
  RUN_HISTORY_CREATED_AT,
  SCOPE_SETTINGS_CASES,
  SERVICE_ACCOUNT_KEY,
  STALE_RUN_AGE_MILLISECONDS,
  SYNCED_ACCOUNT,
  UNSYNCED_ACCOUNT_LOCATIONS,
  VERIFICATION_FAILURE_CASES,
  type DirectorySyncEndpoint,
  type InvalidConnectionSetting,
  type InvalidGroupMappings,
  type InvalidRoleMappings,
  type ProviderFailure,
  type UnsyncedAccountLocation,
} from "./directory-sync-connection.scenarios";

import type { SignedInUser } from "../../../test/helpers/tenant-user-limit";
import type { UUIDType } from "src/common";

const PROVIDER = DIRECTORY_SYNC_PROVIDERS.GOOGLE_WORKSPACE;
const SETUP_PATH = `/api/directory-sync/${PROVIDER}/setup`;
const CONNECTION_PATH = `/api/directory-sync/${PROVIDER}/connection`;

describe("Directory sync connection settings (e2e)", () => {
  let context: DirectorySyncTestContext;
  let otherTenantId: UUIDType;
  let admin: SignedInUser;
  let studentRoleId: UUIDType;

  beforeAll(async () => {
    context = await createDirectorySyncTestContext();
    ({ id: otherTenantId } = await createTenantFactory(context.dbAdmin).create());
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetDirectorySyncTenant(context);
    admin = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN);
    studentRoleId = await findRoleId(SYSTEM_ROLE_SLUGS.STUDENT);
  });

  afterEach(async () => {
    await resetDirectorySyncTenant(context);
  });

  describe("setup details", () => {
    it("returns the client ID and scopes of the tenant's service account key", async () => {
      await storeGoogleServiceAccountKey(context, JSON.stringify(SERVICE_ACCOUNT_KEY));

      const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.SETUP_DETAILS).expect(200);

      expect(response.body.data).toEqual({
        clientId: SERVICE_ACCOUNT_KEY.client_id,
        scopes: GOOGLE_WORKSPACE_DIRECTORY_SCOPES,
      });
    });

    it("asks for the service account key when the tenant has not stored one", async () => {
      const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.SETUP_DETAILS).expect(400);

      expect(response.body).toMatchObject({
        message: DIRECTORY_SYNC_ERROR_KEYS.SERVICE_ACCOUNT_KEY_MISSING,
      });
    });
  });

  describe("connection settings", () => {
    it("returns no connection before one is set up", async () => {
      const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.CONNECTION).expect(200);

      expect(response.body).toEqual({ data: null });
    });

    it("creates a connection waiting for verification, set up by the requesting admin", async () => {
      const response = await putConnectionSettings({
        administratorEmail: ADMINISTRATOR_EMAIL.toUpperCase(),
      }).expect(200);

      expect(response.body.data).toEqual({
        id: expect.any(String),
        provider: PROVIDER,
        status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
        isVerified: false,
        administratorEmail: ADMINISTRATOR_EMAIL,
        scopeType: DIRECTORY_SYNC_SCOPE_TYPES.ALL_USERS,
        scopeExternalIds: [],
        defaultRoleId: studentRoleId,
        archiveUsersOutsideScope: true,
        sendWelcomeEmail: false,
        archiveLimitPercentage: 20,
        lastSuccessfulSyncAt: null,
        missingExternalIds: [],
        roleMappings: [],
        groupMappings: [],
        latestRun: null,
      });
      expect(await findConnection(response.body.data.id)).toMatchObject({
        tenantId: context.tenantId,
        createdByUserId: admin.user.id,
        directoryCustomerId: null,
      });
    });

    it.each(SCOPE_SETTINGS_CASES)("$title", async ({ scopeType, scopeExternalIds, expected }) => {
      const response = await putConnectionSettings({
        scopeType,
        scopeExternalIds: [...scopeExternalIds],
      });

      expect({
        status: response.status,
        scopeExternalIds: response.body.data?.scopeExternalIds,
        message: response.body.message,
      }).toMatchObject(expected);
    });

    it.each(ADMINISTRATOR_CHANGE_CASES)("$title", async ({ administratorEmail, expected }) => {
      const connection = await arrangeConnection();

      const response = await putConnectionSettings({ administratorEmail }).expect(200);

      expect(response.body.data).toMatchObject({ id: connection.id, ...expected });
    });

    it.each(INVALID_CONNECTION_SETTINGS_CASES)(
      "$title",
      async ({ invalidSetting, expectedMessage }) => {
        const response = await putConnectionSettings(
          buildInvalidConnectionSettings(invalidSetting),
        );

        expect(response.body).toMatchObject({
          statusCode: 400,
          ...(expectedMessage && { message: expectedMessage }),
        });
        expect(await findConnectionsInTenant(context.tenantId)).toEqual([]);
      },
    );

    it("returns the connection with its mappings and its latest run", async () => {
      const connection = await arrangeConnection();
      const contentCreatorRoleId = await findRoleId(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      await arrangeRoleMapping(connection, SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const group = await arrangeGroupMapping(connection, MAPPED_DIRECTORY_GROUPS.SUPPORT);
      await arrangeDirectorySyncRun(context, connection, {
        status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
        createdAt: RUN_HISTORY_CREATED_AT[0],
      });
      const latestRun = await arrangeDirectorySyncRun(context, connection, {
        status: DIRECTORY_SYNC_RUN_STATUSES.FAILED,
        createdAt: RUN_HISTORY_CREATED_AT[1],
      });

      const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.CONNECTION).expect(200);

      expect(response.body.data).toMatchObject({
        id: connection.id,
        status: DIRECTORY_SYNC_CONNECTION_STATUSES.ACTIVE,
        isVerified: true,
        roleMappings: [
          {
            externalGroupId: MAPPED_DIRECTORY_GROUPS.SALES.externalGroupId,
            externalGroupEmail: MAPPED_DIRECTORY_GROUPS.SALES.externalGroupEmail,
            roleId: contentCreatorRoleId,
            priority: 0,
          },
        ],
        groupMappings: [
          {
            externalGroupId: MAPPED_DIRECTORY_GROUPS.SUPPORT.externalGroupId,
            externalGroupEmail: MAPPED_DIRECTORY_GROUPS.SUPPORT.externalGroupEmail,
            groupId: group.id,
            groupName: EXISTING_GROUP_NAME,
          },
        ],
        latestRun: { id: latestRun.id, status: DIRECTORY_SYNC_RUN_STATUSES.FAILED },
      });
    });
  });

  describe("verification", () => {
    it("activates the connection with the customer Google returns for the administrator", async () => {
      await arrangeConnection({
        status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
        directoryCustomerId: null,
      });

      const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.VERIFICATION).expect(201);

      expect(response.body.data).toMatchObject({
        status: DIRECTORY_SYNC_CONNECTION_STATUSES.ACTIVE,
        isVerified: true,
      });
      expect(context.googleWorkspaceDirectory.verifyDirectoryAccess).toHaveBeenCalledWith(
        ADMINISTRATOR_EMAIL,
      );
    });

    it.each(VERIFICATION_FAILURE_CASES)(
      "$title",
      async ({ previouslyVerified, providerFailure, expected }) => {
        const connection = await arrangeConnection(
          previouslyVerified
            ? {}
            : {
                status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
                directoryCustomerId: null,
              },
        );
        arrangeVerificationFailure(providerFailure);

        const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.VERIFICATION).expect(400);

        expect({
          message: response.body.message,
          status: (await findConnection(connection.id))?.status,
        }).toEqual(expected);
      },
    );
  });

  describe("directory pickers", () => {
    it("lists the organizational units of the verified directory", async () => {
      await arrangeConnection({
        scopeType: DIRECTORY_SYNC_SCOPE_TYPES.ORGANIZATIONAL_UNITS,
        scopeExternalIds: ["ou-sales"],
      });
      context.googleWorkspaceDirectory.listOrganizationalUnits.mockResolvedValue(
        ORGANIZATIONAL_UNITS,
      );

      const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.ORGANIZATIONAL_UNITS).expect(200);

      expect(response.body.data).toEqual(ORGANIZATIONAL_UNITS);
      expect(context.googleWorkspaceDirectory.listOrganizationalUnits).toHaveBeenCalledWith({
        administratorEmail: ADMINISTRATOR_EMAIL,
        directoryCustomerId: DIRECTORY_CUSTOMER_ID,
        scopeType: DIRECTORY_SYNC_SCOPE_TYPES.ORGANIZATIONAL_UNITS,
        scopeExternalIds: ["ou-sales"],
      });
    });

    it("searches directory groups by the given phrase", async () => {
      await arrangeConnection();
      context.googleWorkspaceDirectory.searchDirectoryGroups.mockResolvedValue(DIRECTORY_GROUPS);

      const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.GROUP_SEARCH).expect(200);

      expect(response.body.data).toEqual(DIRECTORY_GROUPS);
      expect(context.googleWorkspaceDirectory.searchDirectoryGroups).toHaveBeenCalledWith(
        expect.objectContaining({ directoryCustomerId: DIRECTORY_CUSTOMER_ID }),
        GROUP_SEARCH_PHRASE,
      );
    });

    it.each(DIRECTORY_PICKER_CASES)(
      "refuses to read $endpoint before the connection is verified",
      async ({ endpoint }) => {
        await arrangeConnection({
          status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
          directoryCustomerId: null,
        });

        const response = await sendAsAdmin(endpoint).expect(400);

        expect(response.body).toMatchObject({
          message: DIRECTORY_SYNC_ERROR_KEYS.CONNECTION_NOT_ACTIVE,
        });
        expect(context.googleWorkspaceDirectory.listOrganizationalUnits).not.toHaveBeenCalled();
        expect(context.googleWorkspaceDirectory.searchDirectoryGroups).not.toHaveBeenCalled();
      },
    );

    it("reports denied access while searching directory groups", async () => {
      await arrangeConnection();
      context.googleWorkspaceDirectory.searchDirectoryGroups.mockRejectedValue(
        new DirectoryProviderAccessDeniedError("Google denied access"),
      );

      const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.GROUP_SEARCH).expect(400);

      expect(response.body).toMatchObject({
        message: DIRECTORY_SYNC_ERROR_KEYS.DIRECTORY_ACCESS_DENIED,
      });
    });

    it("refuses a group search phrase longer than 100 characters", async () => {
      await arrangeConnection();

      await request(context.app.getHttpServer())
        .get(`${CONNECTION_PATH}/groups`)
        .query({ search: "a".repeat(101) })
        .set("Cookie", admin.cookie)
        .expect(400);

      expect(context.googleWorkspaceDirectory.searchDirectoryGroups).not.toHaveBeenCalled();
    });
  });

  describe("role mappings", () => {
    it("replaces the previous role mappings", async () => {
      const connection = await arrangeConnection();
      await arrangeRoleMapping(connection, SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const adminRoleId = await findRoleId(SYSTEM_ROLE_SLUGS.ADMIN);
      const trainerRoleId = await findRoleId(SYSTEM_ROLE_SLUGS.TRAINER);
      const roleMappings = [
        {
          externalGroupId: "google-group-admins",
          externalGroupEmail: "admins@workspace.test",
          roleId: adminRoleId,
          priority: 0,
        },
        {
          externalGroupId: "google-group-trainers",
          externalGroupEmail: "trainers@workspace.test",
          roleId: trainerRoleId,
          priority: 1,
        },
      ];

      const response = await putRoleMappings(roleMappings).expect(200);

      expect(response.body.data.roleMappings).toEqual(roleMappings);
      expect(await findStoredRoleMappingGroupIds(connection.id)).toEqual([
        "google-group-admins",
        "google-group-trainers",
      ]);
    });

    it.each(INVALID_ROLE_MAPPINGS_CASES)(
      "$title",
      async ({ invalidRoleMappings, expectedMessage }) => {
        const connection = await arrangeConnection();
        await arrangeRoleMapping(connection, SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

        const response = await putRoleMappings(
          await buildInvalidRoleMappings(invalidRoleMappings),
        ).expect(400);

        expect(response.body).toMatchObject({ message: expectedMessage });
        expect(await findStoredRoleMappingGroupIds(connection.id)).toEqual([
          MAPPED_DIRECTORY_GROUPS.SALES.externalGroupId,
        ]);
      },
    );
  });

  describe("group mappings", () => {
    it("creates a Mentingo group for a directory group mapped without one", async () => {
      const connection = await arrangeConnection();
      const existingGroup = await arrangeGroup();

      const response = await putGroupMappings([
        { ...MAPPED_DIRECTORY_GROUPS.SALES, groupId: null },
        { ...MAPPED_DIRECTORY_GROUPS.SUPPORT, groupId: existingGroup.id },
      ]).expect(200);

      const [salesMapping] = await findStoredGroupMappings(
        connection.id,
        MAPPED_DIRECTORY_GROUPS.SALES.externalGroupId,
      );
      expect(response.body.data.groupMappings).toEqual([
        {
          externalGroupId: MAPPED_DIRECTORY_GROUPS.SALES.externalGroupId,
          externalGroupEmail: MAPPED_DIRECTORY_GROUPS.SALES.externalGroupEmail,
          groupId: salesMapping.groupId,
          groupName: MAPPED_DIRECTORY_GROUPS.SALES.externalGroupName,
        },
        {
          externalGroupId: MAPPED_DIRECTORY_GROUPS.SUPPORT.externalGroupId,
          externalGroupEmail: MAPPED_DIRECTORY_GROUPS.SUPPORT.externalGroupEmail,
          groupId: existingGroup.id,
          groupName: EXISTING_GROUP_NAME,
        },
      ]);
      expect(await findGroupIdsInTenant(context.tenantId)).toEqual(
        [existingGroup.id, salesMapping.groupId].sort(),
      );
    });

    it.each(INVALID_GROUP_MAPPINGS_CASES)(
      "$title",
      async ({ invalidGroupMappings, expectedMessage }) => {
        const connection = await arrangeConnection();
        const mappedGroup = await arrangeGroupMapping(connection, MAPPED_DIRECTORY_GROUPS.SUPPORT);

        const response = await putGroupMappings(
          buildInvalidGroupMappings(invalidGroupMappings, mappedGroup.id),
        ).expect(400);

        expect(response.body).toMatchObject({ message: expectedMessage });
        expect(await findGroupIdsInTenant(context.tenantId)).toEqual([mappedGroup.id]);
        expect(await findStoredGroupMappings(connection.id)).toMatchObject([
          { externalGroupId: MAPPED_DIRECTORY_GROUPS.SUPPORT.externalGroupId },
        ]);
      },
    );
  });

  describe("runs", () => {
    it("lists runs newest first, one page at a time", async () => {
      const connection = await arrangeConnection();
      const runs = [];
      for (const createdAt of RUN_HISTORY_CREATED_AT) {
        runs.push(
          await arrangeDirectorySyncRun(context, connection, {
            status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
            createdAt,
          }),
        );
      }
      const [oldestRun, middleRun, newestRun] = runs;

      const firstPage = await listRuns({ page: 1, perPage: 2 }).expect(200);
      const secondPage = await listRuns({ page: 2, perPage: 2 }).expect(200);

      expect({
        firstPageRunIds: firstPage.body.data.map((run: { id: UUIDType }) => run.id),
        secondPageRunIds: secondPage.body.data.map((run: { id: UUIDType }) => run.id),
        pagination: secondPage.body.pagination,
      }).toEqual({
        firstPageRunIds: [newestRun.id, middleRun.id],
        secondPageRunIds: [oldestRun.id],
        pagination: { totalItems: 3, page: 2, perPage: 2 },
      });
    });

    it("refuses a manual sync before the connection is verified", async () => {
      const connection = await arrangeConnection({
        status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
        directoryCustomerId: null,
      });

      const response = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.MANUAL_SYNC).expect(400);

      expect(response.body).toMatchObject({
        message: DIRECTORY_SYNC_ERROR_KEYS.CONNECTION_NOT_ACTIVE,
      });
      expect(await findDirectorySyncRunsForConnection(context, connection.id)).toEqual([]);
    });
  });

  describe("disconnecting", () => {
    it("removes the connection and leaves its synced users as unsynced accounts", async () => {
      const connection = await arrangeConnection();
      const account = await arrangeLinkedDirectoryAccount(context, connection, SYNCED_ACCOUNT);
      await arrangeRoleMapping(connection, SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      await arrangeDirectorySyncRun(context, connection, {
        status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
      });

      await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.DISCONNECT).expect(204);

      const connectionResponse = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.CONNECTION).expect(200);
      expect(connectionResponse.body).toEqual({ data: null });
      expect(await findAccount(account.id)).toEqual({
        id: account.id,
        archived: false,
        deletedAt: null,
        identityExternalId: null,
      });
    });

    it("disconnects once a run that stopped making progress is closed", async () => {
      const connection = await arrangeConnection();
      await arrangeDirectorySyncRun(context, connection, {
        status: DIRECTORY_SYNC_RUN_STATUSES.RUNNING,
        createdAt: new Date(Date.now() - STALE_RUN_AGE_MILLISECONDS).toISOString(),
        updatedAt: new Date(Date.now() - STALE_RUN_AGE_MILLISECONDS).toISOString(),
      });

      await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.DISCONNECT).expect(204);

      expect(await findConnection(connection.id)).toBeNull();
    });
  });

  describe("access", () => {
    it.each(ENDPOINT_WITHOUT_PERMISSION_CASES)(
      "refuses $endpoint to a user without directory sync management",
      async ({ endpoint }) => {
        const connection = await arrangeConnection();
        const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);

        await sendDirectorySyncRequest(endpoint).set("Cookie", student.cookie).expect(403);

        expect(await findConnection(connection.id)).toEqual(connection);
      },
    );

    it.each(ENDPOINT_WITHOUT_CONNECTION_CASES)(
      "answers $endpoint with not found before a connection is set up",
      async ({ endpoint }) => {
        const response = await sendAsAdmin(endpoint).expect(404);

        expect(response.body).toMatchObject({
          message: DIRECTORY_SYNC_ERROR_KEYS.CONNECTION_NOT_FOUND,
        });
      },
    );

    it("refuses a provider that is not supported", async () => {
      await request(context.app.getHttpServer())
        .get("/api/directory-sync/unknown_directory/connection")
        .set("Cookie", admin.cookie)
        .expect(400);
    });

    it("refuses a request without a signed-in user", async () => {
      await request(context.app.getHttpServer()).get(CONNECTION_PATH).expect(401);
    });
  });

  describe("tenant isolation", () => {
    it("neither shows nor changes another tenant's connection", async () => {
      const otherTenantAdmin = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN, {
        tenantId: otherTenantId,
      });
      const otherTenantConnection = await arrangeDirectorySyncConnection(context, {
        tenantId: otherTenantId,
        createdByUserId: otherTenantAdmin.id,
      });

      const connectionResponse = await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.CONNECTION).expect(200);
      await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.ROLE_MAPPINGS).expect(404);
      await sendAsAdmin(DIRECTORY_SYNC_ENDPOINTS.DISCONNECT).expect(404);

      expect(connectionResponse.body).toEqual({ data: null });
      expect(await findConnection(otherTenantConnection.id)).toEqual({
        ...otherTenantConnection,
        tenantId: otherTenantId,
      });
      expect(await findStoredRoleMappingGroupIds(otherTenantConnection.id)).toEqual([]);
    });

    it.each(ROLE_RESTORE_WITHOUT_SYNCED_USER_CASES)("$title", async ({ accountLocation }) => {
      const account = await arrangeUnsyncedAccount(accountLocation);

      const response = await request(context.app.getHttpServer())
        .delete(`/api/directory-sync/users/${account.id}/role-override`)
        .set("Cookie", admin.cookie)
        .expect(404);

      expect(response.body).toMatchObject({ message: DIRECTORY_SYNC_ERROR_KEYS.USER_NOT_SYNCED });
      expect(await findIdentityRolesOverridden(account.id)).toEqual(
        match(accountLocation)
          .with(UNSYNCED_ACCOUNT_LOCATIONS.SAME_TENANT_WITHOUT_LINK, () => [])
          .with(UNSYNCED_ACCOUNT_LOCATIONS.OTHER_TENANT, () => [
            { rolesOverridden: true, tenantId: otherTenantId },
          ])
          .exhaustive(),
      );
    });
  });

  const arrangeConnection = (attributes: DirectorySyncConnectionAttributes = {}) =>
    arrangeDirectorySyncConnection(context, {
      createdByUserId: admin.user.id,
      administratorEmail: ADMINISTRATOR_EMAIL,
      ...attributes,
    });

  const arrangeRoleMapping = (connection: DirectorySyncConnection, roleSlug: SystemRoleSlug) =>
    context.runAsTenant(context.tenantId, () =>
      createDirectorySyncRoleMappingFactory(context.db).create({
        tenantId: context.tenantId,
        connectionId: connection.id,
        externalGroupId: MAPPED_DIRECTORY_GROUPS.SALES.externalGroupId,
        externalGroupEmail: MAPPED_DIRECTORY_GROUPS.SALES.externalGroupEmail,
        roleSlug,
        priority: 0,
      }),
    );

  const arrangeGroup = () =>
    context.runAsTenant(context.tenantId, () =>
      createGroupFactory(context.db).create({ name: EXISTING_GROUP_NAME }),
    );

  const arrangeGroupMapping = async (
    connection: DirectorySyncConnection,
    directoryGroup: { externalGroupId: string; externalGroupEmail: string },
  ) => {
    const group = await arrangeGroup();
    await context.runAsTenant(context.tenantId, () =>
      createDirectorySyncGroupMappingFactory(context.db).create({
        tenantId: context.tenantId,
        connectionId: connection.id,
        externalGroupId: directoryGroup.externalGroupId,
        externalGroupEmail: directoryGroup.externalGroupEmail,
        groupId: group.id,
      }),
    );

    return group;
  };

  const arrangeUnsyncedAccount = (accountLocation: UnsyncedAccountLocation) =>
    match(accountLocation)
      .with(UNSYNCED_ACCOUNT_LOCATIONS.SAME_TENANT_WITHOUT_LINK, () =>
        arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT),
      )
      .with(UNSYNCED_ACCOUNT_LOCATIONS.OTHER_TENANT, async () => {
        const otherTenantAdmin = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN, {
          tenantId: otherTenantId,
        });
        const otherTenantConnection = await arrangeDirectorySyncConnection(context, {
          tenantId: otherTenantId,
          createdByUserId: otherTenantAdmin.id,
        });

        return arrangeLinkedDirectoryAccount(context, otherTenantConnection, {
          ...SYNCED_ACCOUNT,
          rolesOverridden: true,
        });
      })
      .exhaustive();

  const arrangeVerificationFailure = (providerFailure: ProviderFailure) => {
    const { verifyDirectoryAccess } = context.googleWorkspaceDirectory;

    match(providerFailure)
      .with(PROVIDER_FAILURES.ACCESS_DENIED, () =>
        verifyDirectoryAccess.mockRejectedValue(
          new DirectoryProviderAccessDeniedError("Google denied access"),
        ),
      )
      .with(PROVIDER_FAILURES.NOT_CONFIGURED, () =>
        verifyDirectoryAccess.mockImplementation(context.verifyDirectoryAccessWithGoogle),
      )
      .exhaustive();
  };

  const findRoleId = (roleSlug: SystemRoleSlug) =>
    context.runAsTenant(context.tenantId, () =>
      findPermissionRoleIdInTests(context.db, context.tenantId, roleSlug),
    );

  const buildConnectionSettings = (overrides: Record<string, unknown> = {}) => ({
    administratorEmail: ADMINISTRATOR_EMAIL,
    scopeType: DIRECTORY_SYNC_SCOPE_TYPES.ALL_USERS,
    scopeExternalIds: [],
    archiveUsersOutsideScope: true,
    sendWelcomeEmail: false,
    archiveLimitPercentage: 20,
    ...overrides,
  });

  const putConnectionSettings = (overrides: Record<string, unknown> = {}) =>
    request(context.app.getHttpServer())
      .put(CONNECTION_PATH)
      .set("Cookie", admin.cookie)
      .send(buildConnectionSettings({ defaultRoleId: studentRoleId, ...overrides }));

  const buildInvalidConnectionSettings = (invalidSetting: InvalidConnectionSetting) =>
    match(invalidSetting)
      .with(INVALID_CONNECTION_SETTINGS.UNKNOWN_DEFAULT_ROLE, () => ({
        defaultRoleId: faker.string.uuid(),
      }))
      .with(INVALID_CONNECTION_SETTINGS.ARCHIVE_LIMIT_BELOW_MINIMUM, () => ({
        archiveLimitPercentage: 0,
      }))
      .with(INVALID_CONNECTION_SETTINGS.ARCHIVE_LIMIT_ABOVE_MAXIMUM, () => ({
        archiveLimitPercentage: 101,
      }))
      .with(INVALID_CONNECTION_SETTINGS.MALFORMED_ADMINISTRATOR_EMAIL, () => ({
        administratorEmail: "it-admin",
      }))
      .exhaustive();

  const putRoleMappings = (roleMappings: unknown[]) =>
    request(context.app.getHttpServer())
      .put(`${CONNECTION_PATH}/role-mappings`)
      .set("Cookie", admin.cookie)
      .send(roleMappings);

  const buildInvalidRoleMappings = async (invalidRoleMappings: InvalidRoleMappings) => {
    const adminRoleId = await findRoleId(SYSTEM_ROLE_SLUGS.ADMIN);
    const adminsMapping = {
      externalGroupId: "google-group-admins",
      externalGroupEmail: "admins@workspace.test",
      roleId: adminRoleId,
      priority: 0,
    };
    const trainersMapping = {
      externalGroupId: "google-group-trainers",
      externalGroupEmail: "trainers@workspace.test",
      roleId: adminRoleId,
      priority: 1,
    };

    return match(invalidRoleMappings)
      .with(INVALID_ROLE_MAPPINGS.DUPLICATE_GROUP, () => [
        adminsMapping,
        { ...trainersMapping, externalGroupId: adminsMapping.externalGroupId },
      ])
      .with(INVALID_ROLE_MAPPINGS.DUPLICATE_PRIORITY, () => [
        adminsMapping,
        { ...trainersMapping, priority: adminsMapping.priority },
      ])
      .with(INVALID_ROLE_MAPPINGS.UNKNOWN_ROLE, () => [
        { ...adminsMapping, roleId: faker.string.uuid() },
      ])
      .exhaustive();
  };

  const putGroupMappings = (groupMappings: unknown[]) =>
    request(context.app.getHttpServer())
      .put(`${CONNECTION_PATH}/group-mappings`)
      .set("Cookie", admin.cookie)
      .send({ language: SUPPORTED_LANGUAGES.EN, groupMappings });

  const buildInvalidGroupMappings = (
    invalidGroupMappings: InvalidGroupMappings,
    existingGroupId: UUIDType,
  ) =>
    match(invalidGroupMappings)
      .with(INVALID_GROUP_MAPPINGS.DUPLICATE_DIRECTORY_GROUP, () => [
        { ...MAPPED_DIRECTORY_GROUPS.SALES, groupId: null },
        { ...MAPPED_DIRECTORY_GROUPS.SALES, groupId: null },
      ])
      .with(INVALID_GROUP_MAPPINGS.DUPLICATE_MENTINGO_GROUP, () => [
        { ...MAPPED_DIRECTORY_GROUPS.SALES, groupId: existingGroupId },
        { ...MAPPED_DIRECTORY_GROUPS.SUPPORT, groupId: existingGroupId },
      ])
      .with(INVALID_GROUP_MAPPINGS.UNKNOWN_MENTINGO_GROUP, () => [
        { ...MAPPED_DIRECTORY_GROUPS.SALES, groupId: faker.string.uuid() },
      ])
      .exhaustive();

  const listRuns = (pagination: { page: number; perPage: number }) =>
    request(context.app.getHttpServer())
      .get(`${CONNECTION_PATH}/runs`)
      .query(pagination)
      .set("Cookie", admin.cookie);

  const sendAsAdmin = (endpoint: DirectorySyncEndpoint) =>
    sendDirectorySyncRequest(endpoint).set("Cookie", admin.cookie);

  const sendDirectorySyncRequest = (endpoint: DirectorySyncEndpoint) => {
    const roleId = studentRoleId;
    const server = context.app.getHttpServer();

    return match(endpoint)
      .with(DIRECTORY_SYNC_ENDPOINTS.SETUP_DETAILS, () => request(server).get(SETUP_PATH))
      .with(DIRECTORY_SYNC_ENDPOINTS.CONNECTION, () => request(server).get(CONNECTION_PATH))
      .with(DIRECTORY_SYNC_ENDPOINTS.CONNECTION_SETTINGS, () =>
        request(server)
          .put(CONNECTION_PATH)
          .send(buildConnectionSettings({ defaultRoleId: roleId })),
      )
      .with(DIRECTORY_SYNC_ENDPOINTS.VERIFICATION, () =>
        request(server).post(`${CONNECTION_PATH}/verification`),
      )
      .with(DIRECTORY_SYNC_ENDPOINTS.ORGANIZATIONAL_UNITS, () =>
        request(server).get(`${CONNECTION_PATH}/organizational-units`),
      )
      .with(DIRECTORY_SYNC_ENDPOINTS.GROUP_SEARCH, () =>
        request(server).get(`${CONNECTION_PATH}/groups`).query({ search: GROUP_SEARCH_PHRASE }),
      )
      .with(DIRECTORY_SYNC_ENDPOINTS.ROLE_MAPPINGS, () =>
        request(server)
          .put(`${CONNECTION_PATH}/role-mappings`)
          .send([
            {
              externalGroupId: MAPPED_DIRECTORY_GROUPS.SALES.externalGroupId,
              externalGroupEmail: MAPPED_DIRECTORY_GROUPS.SALES.externalGroupEmail,
              roleId,
              priority: 0,
            },
          ]),
      )
      .with(DIRECTORY_SYNC_ENDPOINTS.GROUP_MAPPINGS, () =>
        request(server)
          .put(`${CONNECTION_PATH}/group-mappings`)
          .send({
            language: SUPPORTED_LANGUAGES.EN,
            groupMappings: [{ ...MAPPED_DIRECTORY_GROUPS.SALES, groupId: null }],
          }),
      )
      .with(DIRECTORY_SYNC_ENDPOINTS.MANUAL_SYNC, () =>
        request(server).post(`${CONNECTION_PATH}/synchronizations`),
      )
      .with(DIRECTORY_SYNC_ENDPOINTS.RUN_HISTORY, () =>
        request(server).get(`${CONNECTION_PATH}/runs`),
      )
      .with(DIRECTORY_SYNC_ENDPOINTS.DISCONNECT, () => request(server).delete(CONNECTION_PATH))
      .exhaustive();
  };

  const findConnection = async (connectionId: UUIDType) => {
    const [connection] = await context.dbAdmin
      .select()
      .from(directorySyncConnections)
      .where(eq(directorySyncConnections.id, connectionId));

    return connection ?? null;
  };

  const findConnectionsInTenant = (tenantId: UUIDType) =>
    context.dbAdmin
      .select({ id: directorySyncConnections.id })
      .from(directorySyncConnections)
      .where(eq(directorySyncConnections.tenantId, tenantId));

  const findStoredRoleMappingGroupIds = async (connectionId: UUIDType) => {
    const roleMappings = await context.dbAdmin
      .select({ externalGroupId: directorySyncRoleMappings.externalGroupId })
      .from(directorySyncRoleMappings)
      .where(eq(directorySyncRoleMappings.connectionId, connectionId));

    return roleMappings.map((roleMapping) => roleMapping.externalGroupId).sort();
  };

  const findStoredGroupMappings = async (connectionId: UUIDType, externalGroupId?: string) => {
    const groupMappings = await context.dbAdmin
      .select({
        externalGroupId: directorySyncGroupMappings.externalGroupId,
        groupId: directorySyncGroupMappings.groupId,
      })
      .from(directorySyncGroupMappings)
      .where(eq(directorySyncGroupMappings.connectionId, connectionId));

    return groupMappings.filter(
      (groupMapping) => !externalGroupId || groupMapping.externalGroupId === externalGroupId,
    );
  };

  const findGroupIdsInTenant = async (tenantId: UUIDType) => {
    const tenantGroups = await context.dbAdmin
      .select({ id: groups.id })
      .from(groups)
      .where(eq(groups.tenantId, tenantId));

    return tenantGroups.map((group) => group.id).sort();
  };

  const findAccount = async (userId: UUIDType) => {
    const [account] = await context.dbAdmin
      .select({
        id: users.id,
        archived: users.archived,
        deletedAt: users.deletedAt,
        identityExternalId: userExternalIdentities.externalId,
      })
      .from(users)
      .leftJoin(userExternalIdentities, eq(userExternalIdentities.userId, users.id))
      .where(eq(users.id, userId));

    return account ?? null;
  };

  const findIdentityRolesOverridden = (userId: UUIDType) =>
    context.dbAdmin
      .select({
        rolesOverridden: userExternalIdentities.rolesOverridden,
        tenantId: userExternalIdentities.tenantId,
      })
      .from(userExternalIdentities)
      .where(eq(userExternalIdentities.userId, userId));
});
