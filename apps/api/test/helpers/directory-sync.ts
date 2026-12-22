import { setTimeout as delay } from "node:timers/promises";

import { SYSTEM_ROLE_SLUGS, type SystemRoleSlug } from "@repo/shared";
import { eq } from "drizzle-orm";

import { directorySyncRuns } from "src/storage/schema";

import {
  createDirectorySyncConnectionFactory,
  createDirectorySyncRunFactory,
  createUserExternalIdentityFactory,
} from "../factory/directory-sync.factory";
import { createSecretFactory } from "../factory/secret.factory";
import { createUserFactory } from "../factory/user.factory";

import {
  createUserManagementTestContext,
  resetUserManagementTenant,
  type UserManagementTestContext,
} from "./user-management";

import type { UUIDType } from "src/common";
import type { DirectoryUser } from "src/directory-sync/directory-sync.types";
import type { GoogleWorkspaceDirectoryClient } from "src/directory-sync/providers/google-workspace-directory.client";
import type { DirectorySyncService } from "src/directory-sync/services/directory-sync.service";
import type { directorySyncConnections } from "src/storage/schema";

export type DirectorySyncConnection = typeof directorySyncConnections.$inferSelect;

export type DirectorySyncConnectionAttributes = NonNullable<
  Parameters<ReturnType<typeof createDirectorySyncConnectionFactory>["create"]>[0]
>;

type DirectorySyncRunAttributes = NonNullable<
  Parameters<ReturnType<typeof createDirectorySyncRunFactory>["create"]>[0]
>;

export const DIRECTORY_CUSTOMER_ID = "C0workspace";

const RUN_COMPLETION_TIMEOUT_MILLISECONDS = 15_000;
const RUN_POLL_INTERVAL_MILLISECONDS = 200;

const spyOnGoogleWorkspaceDirectory = (client: GoogleWorkspaceDirectoryClient) => ({
  verifyDirectoryAccess: jest.spyOn(client, "verifyDirectoryAccess"),
  listDirectoryUsersInScope: jest.spyOn(client, "listDirectoryUsersInScope"),
  listOrganizationalUnits: jest.spyOn(client, "listOrganizationalUnits"),
  searchDirectoryGroups: jest.spyOn(client, "searchDirectoryGroups"),
});

export type GoogleWorkspaceDirectoryDouble = ReturnType<typeof spyOnGoogleWorkspaceDirectory>;

export type DirectorySyncTestContext = UserManagementTestContext & {
  googleWorkspaceDirectory: GoogleWorkspaceDirectoryDouble;
  verifyDirectoryAccessWithGoogle: GoogleWorkspaceDirectoryClient["verifyDirectoryAccess"];
  directorySyncService: DirectorySyncService;
};

/**
 * Boots the app with RLS enforced and replaces the Google Workspace calls with spies. Reading
 * the setup details stays real: it only parses the tenant's stored service account key.
 * Directory sync classes are imported after the app module, which resolves their circular
 * imports with the group and user modules.
 */
export async function createDirectorySyncTestContext(): Promise<DirectorySyncTestContext> {
  const context = await createUserManagementTestContext();
  const { GoogleWorkspaceDirectoryClient } = await import(
    "src/directory-sync/providers/google-workspace-directory.client"
  );
  const { DirectorySyncService } = await import(
    "src/directory-sync/services/directory-sync.service"
  );
  const googleWorkspaceDirectoryClient = context.app.get(GoogleWorkspaceDirectoryClient);

  return {
    ...context,
    verifyDirectoryAccessWithGoogle: googleWorkspaceDirectoryClient.verifyDirectoryAccess.bind(
      googleWorkspaceDirectoryClient,
    ),
    googleWorkspaceDirectory: spyOnGoogleWorkspaceDirectory(googleWorkspaceDirectoryClient),
    directorySyncService: context.app.get(DirectorySyncService),
  };
}

/** Stores the tenant's Google service account key as an admin would in the integrations page. */
export async function storeGoogleServiceAccountKey(
  context: DirectorySyncTestContext,
  serializedServiceAccountKey: string,
) {
  const { EnvService } = await import("src/env/services/env.service");
  const { DIRECTORY_SYNC_SECRETS } = await import("src/env/env.config");

  await context.runAsTenant(context.tenantId, () =>
    createSecretFactory(context.app.get(EnvService)).create({
      name: DIRECTORY_SYNC_SECRETS.GOOGLE_SERVICE_ACCOUNT_KEY,
      value: serializedServiceAccountKey,
    }),
  );
}

/** Clears the tenant and answers like a Workspace that grants access and has no users. */
export async function resetDirectorySyncTenant(context: DirectorySyncTestContext) {
  await resetUserManagementTenant(context);

  const { googleWorkspaceDirectory } = context;
  googleWorkspaceDirectory.verifyDirectoryAccess.mockReset();
  googleWorkspaceDirectory.verifyDirectoryAccess.mockResolvedValue({
    directoryCustomerId: DIRECTORY_CUSTOMER_ID,
  });
  googleWorkspaceDirectory.listDirectoryUsersInScope.mockReset();
  googleWorkspaceDirectory.listDirectoryUsersInScope.mockResolvedValue([]);
  googleWorkspaceDirectory.listOrganizationalUnits.mockReset();
  googleWorkspaceDirectory.listOrganizationalUnits.mockResolvedValue([]);
  googleWorkspaceDirectory.searchDirectoryGroups.mockReset();
  googleWorkspaceDirectory.searchDirectoryGroups.mockResolvedValue([]);
}

/** Seeds a verified connection; it is set up by `createdByUserId` in that user's tenant. */
export async function arrangeDirectorySyncConnection(
  { db, runAsTenant, tenantId: defaultTenantId }: DirectorySyncTestContext,
  attributes: DirectorySyncConnectionAttributes,
) {
  const tenantId = attributes.tenantId ?? defaultTenantId;

  return runAsTenant(tenantId, () =>
    createDirectorySyncConnectionFactory(db).create({ ...attributes, tenantId }),
  );
}

export type LinkedDirectoryAccountState = {
  email: string;
  externalId: string;
  archived?: boolean;
  archivedByDirectorySync?: boolean;
  rolesOverridden?: boolean;
  roleSlug?: SystemRoleSlug;
};

/** Seeds an account that an earlier sync linked to the given directory user. */
export async function arrangeLinkedDirectoryAccount(
  { db, runAsTenant }: DirectorySyncTestContext,
  connection: DirectorySyncConnection,
  state: LinkedDirectoryAccountState,
) {
  return runAsTenant(connection.tenantId, async () => {
    const account = await createUserFactory(db).create({
      tenantId: connection.tenantId,
      email: state.email,
      archived: state.archived ?? false,
      roleSlug: state.roleSlug ?? SYSTEM_ROLE_SLUGS.STUDENT,
    });
    await createUserExternalIdentityFactory(db).create({
      tenantId: connection.tenantId,
      userId: account.id,
      connectionId: connection.id,
      externalId: state.externalId,
      archivedByDirectorySync: state.archivedByDirectorySync ?? false,
      rolesOverridden: state.rolesOverridden ?? false,
    });

    return account;
  });
}

export async function arrangeDirectorySyncRun(
  { db, runAsTenant }: DirectorySyncTestContext,
  connection: DirectorySyncConnection,
  attributes: Omit<DirectorySyncRunAttributes, "connectionId" | "tenantId">,
) {
  return runAsTenant(connection.tenantId, () =>
    createDirectorySyncRunFactory(db).create({
      ...attributes,
      tenantId: connection.tenantId,
      connectionId: connection.id,
    }),
  );
}

export const buildDirectoryUser = (overrides: Partial<DirectoryUser> = {}): DirectoryUser => ({
  externalId: "google-user-anna",
  email: "anna@workspace.test",
  firstName: "Anna",
  lastName: "Synced",
  isSuspended: false,
  groupExternalIds: [],
  ...overrides,
});

export async function findDirectorySyncRun({ dbAdmin }: DirectorySyncTestContext, runId: UUIDType) {
  const [run] = await dbAdmin
    .select()
    .from(directorySyncRuns)
    .where(eq(directorySyncRuns.id, runId));

  return run ?? null;
}

export async function findDirectorySyncRunsForConnection(
  { dbAdmin }: DirectorySyncTestContext,
  connectionId: UUIDType,
) {
  return dbAdmin
    .select()
    .from(directorySyncRuns)
    .where(eq(directorySyncRuns.connectionId, connectionId));
}

/**
 * Runs one queued sync directly in the connection's tenant, the way the worker does, and returns
 * the finished run row.
 */
export async function synchronizeDirectoryRun(
  context: DirectorySyncTestContext,
  connection: DirectorySyncConnection,
  attributes: Omit<DirectorySyncRunAttributes, "connectionId" | "tenantId"> = {},
) {
  const queuedRun = await arrangeDirectorySyncRun(context, connection, attributes);

  await context.runAsTenant(connection.tenantId, () =>
    context.directorySyncService.synchronizeDirectoryForRun(queuedRun.id),
  );

  return findDirectorySyncRun(context, queuedRun.id);
}

/** The worker processes queued jobs in the background; poll until the run has finished. */
export async function waitForDirectorySyncRunToFinish(
  context: DirectorySyncTestContext,
  runId: UUIDType,
) {
  const deadline = Date.now() + RUN_COMPLETION_TIMEOUT_MILLISECONDS;

  while (Date.now() < deadline) {
    const run = await findDirectorySyncRun(context, runId);

    if (run?.finishedAt) return run;

    await delay(RUN_POLL_INTERVAL_MILLISECONDS);
  }

  throw new Error(`Directory sync run ${runId} did not finish in time`);
}
