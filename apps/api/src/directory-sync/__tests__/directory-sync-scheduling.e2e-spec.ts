import {
  DIRECTORY_SYNC_RUN_STATUSES,
  DIRECTORY_SYNC_RUN_TRIGGERS,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { inArray } from "drizzle-orm";

import { dbAls } from "src/storage/db/db-als.store";
import { users } from "src/storage/schema";

import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createTenantFactory } from "../../../test/factory/tenant.factory";
import {
  arrangeDirectorySyncConnection,
  arrangeDirectorySyncRun,
  buildDirectoryUser,
  createDirectorySyncTestContext,
  findDirectorySyncRun,
  findDirectorySyncRunsForConnection,
  resetDirectorySyncTenant,
  waitForDirectorySyncRunToFinish,
  type DirectorySyncTestContext,
} from "../../../test/helpers/directory-sync";
import { arrangeUserWithRole } from "../../../test/helpers/user-management";
import { DirectorySyncCron } from "../workers/directory-sync.cron";

import {
  DEFAULT_TENANT_DIRECTORY_USER,
  LAST_SUCCESSFUL_SYNC_AT,
  OTHER_TENANT_DIRECTORY_USER,
  SCHEDULED_CONNECTION_CASES,
  STALE_RUN_AGE_MILLISECONDS,
} from "./directory-sync-scheduling.scenarios";

import type { UserWithCredentials } from "../../../test/factory/user.factory";
import type { UUIDType } from "src/common";
import type { DirectoryUser } from "src/directory-sync/directory-sync.types";

describe("Directory sync scheduling (e2e)", () => {
  let context: DirectorySyncTestContext;
  let directorySyncCron: DirectorySyncCron;
  let otherTenantId: UUIDType;
  let admin: UserWithCredentials;

  beforeAll(async () => {
    context = await createDirectorySyncTestContext();
    directorySyncCron = context.app.get(DirectorySyncCron);
    ({ id: otherTenantId } = await createTenantFactory(context.dbAdmin).create());
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetDirectorySyncTenant(context);
    admin = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN);
  });

  afterEach(async () => {
    await resetDirectorySyncTenant(context);
  });

  it.each(SCHEDULED_CONNECTION_CASES)(
    "$title",
    async ({ status, directoryCustomerId, expectedScheduledRunCount }) => {
      const connection = await arrangeDirectorySyncConnection(context, {
        createdByUserId: admin.id,
        status,
        directoryCustomerId,
        lastSuccessfulSyncAt: LAST_SUCCESSFUL_SYNC_AT,
      });

      await directorySyncCron.requestScheduledDirectorySyncs();

      const scheduledRuns = await findDirectorySyncRunsForConnection(context, connection.id);
      await Promise.all(
        scheduledRuns.map((run) => waitForDirectorySyncRunToFinish(context, run.id)),
      );
      expect(scheduledRuns).toHaveLength(expectedScheduledRunCount);
    },
  );

  it("does not queue a second run while one is still unfinished", async () => {
    const connection = await arrangeScheduledConnection();
    const queuedRun = await arrangeDirectorySyncRun(context, connection, {});

    await directorySyncCron.requestScheduledDirectorySyncs();

    expect(await findDirectorySyncRunsForConnection(context, connection.id)).toEqual([queuedRun]);
  });

  it("closes a run that stopped making progress and queues a fresh one", async () => {
    const connection = await arrangeScheduledConnection();
    const staleSince = new Date(Date.now() - STALE_RUN_AGE_MILLISECONDS).toISOString();
    const staleRun = await arrangeDirectorySyncRun(context, connection, {
      createdAt: staleSince,
      updatedAt: staleSince,
    });
    context.googleWorkspaceDirectory.listDirectoryUsersInScope.mockResolvedValue([
      buildDirectoryUser(DEFAULT_TENANT_DIRECTORY_USER),
    ]);

    await directorySyncCron.requestScheduledDirectorySyncs();

    const [scheduledRun] = (
      await findDirectorySyncRunsForConnection(context, connection.id)
    ).filter((run) => run.id !== staleRun.id);
    expect({
      staleRun: await findDirectorySyncRun(context, staleRun.id),
      scheduledRun: await waitForDirectorySyncRunToFinish(context, scheduledRun.id),
    }).toMatchObject({
      staleRun: { status: DIRECTORY_SYNC_RUN_STATUSES.FAILED },
      scheduledRun: {
        status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
        trigger: DIRECTORY_SYNC_RUN_TRIGGERS.SCHEDULE,
        triggeredByUserId: null,
        createdUsersCount: 1,
      },
    });
  });

  it("synchronizes each tenant's directory through the queue in its own tenant", async () => {
    await context.runAsTenant(otherTenantId, () => createSettingsFactory(context.db).create());
    const otherTenantAdmin = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN, {
      tenantId: otherTenantId,
    });
    const defaultTenantConnection = await arrangeScheduledConnection();
    const otherTenantConnection = await arrangeDirectorySyncConnection(context, {
      tenantId: otherTenantId,
      createdByUserId: otherTenantAdmin.id,
      lastSuccessfulSyncAt: LAST_SUCCESSFUL_SYNC_AT,
    });
    const directoryUsersByTenantId = new Map<string, DirectoryUser[]>([
      [context.tenantId, [buildDirectoryUser(DEFAULT_TENANT_DIRECTORY_USER)]],
      [otherTenantId, [buildDirectoryUser(OTHER_TENANT_DIRECTORY_USER)]],
    ]);
    context.googleWorkspaceDirectory.listDirectoryUsersInScope.mockImplementation(
      async () => directoryUsersByTenantId.get(dbAls.getStore()?.tenantId ?? "") ?? [],
    );

    await directorySyncCron.requestScheduledDirectorySyncs();

    const finishedRuns = await Promise.all(
      [defaultTenantConnection, otherTenantConnection].map(async (connection) => {
        const [scheduledRun] = await findDirectorySyncRunsForConnection(context, connection.id);

        return waitForDirectorySyncRunToFinish(context, scheduledRun.id);
      }),
    );
    expect(finishedRuns).toMatchObject([
      {
        tenantId: context.tenantId,
        status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
        createdUsersCount: 1,
      },
      {
        tenantId: otherTenantId,
        status: DIRECTORY_SYNC_RUN_STATUSES.SUCCEEDED,
        createdUsersCount: 1,
      },
    ]);
    expect(
      await findUserTenants([
        DEFAULT_TENANT_DIRECTORY_USER.email,
        OTHER_TENANT_DIRECTORY_USER.email,
      ]),
    ).toEqual(
      [
        { email: DEFAULT_TENANT_DIRECTORY_USER.email, tenantId: context.tenantId },
        { email: OTHER_TENANT_DIRECTORY_USER.email, tenantId: otherTenantId },
      ].sort((first, second) => first.email.localeCompare(second.email)),
    );
  });

  const arrangeScheduledConnection = () =>
    arrangeDirectorySyncConnection(context, {
      createdByUserId: admin.id,
      lastSuccessfulSyncAt: LAST_SUCCESSFUL_SYNC_AT,
    });

  const findUserTenants = (emails: string[]) =>
    context.dbAdmin
      .select({ email: users.email, tenantId: users.tenantId })
      .from(users)
      .where(inArray(users.email, emails))
      .orderBy(users.email);
});
