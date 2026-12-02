import { SYSTEM_ROLE_SLUGS, type SystemRoleSlug } from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";

import { setJsonbField } from "src/common/helpers/sqlHelpers";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { outboxEvents, settings } from "src/storage/schema";

import { createE2ETest } from "../create-e2e-test";
import { createSettingsFactory } from "../factory/settings.factory";
import { createUserFactory } from "../factory/user.factory";

import {
  resetTenantUserLimit,
  TENANT_USER_LIMIT_TEST_PASSWORD,
  type SignedInUser,
  type TenantUserLimitTestContext,
} from "./tenant-user-limit";
import { cookieFor, truncateAllTables } from "./test-helpers";

import type { UserWithCredentials } from "../factory/user.factory";

export type UserManagementTestContext = TenantUserLimitTestContext;

/** Boots the app with RLS enforced, so user management runs as it does in production. */
export async function createUserManagementTestContext({
  manualAutomationEmails = false,
} = {}): Promise<UserManagementTestContext> {
  const { app, defaultTenantId, runAsTenant } = await createE2ETest({
    useDbProxy: true,
    manualAutomationEmails,
  });

  return {
    app,
    db: app.get(DB),
    dbAdmin: app.get(DB_ADMIN),
    tenantId: defaultTenantId,
    runAsTenant,
  };
}

export async function resetUserManagementTenant(context: UserManagementTestContext) {
  await context.runAsTenant(context.tenantId, () => truncateAllTables(context.dbAdmin, context.db));
  await resetTenantUserLimit(context);
}

/**
 * Seeds a user holding one system role, with the settings that role gets on sign-up. The user
 * joins the context's tenant unless the overrides name another one.
 */
export async function arrangeUserWithRole(
  context: UserManagementTestContext,
  roleSlug: SystemRoleSlug,
  overrides: Partial<UserWithCredentials> = {},
): Promise<UserWithCredentials> {
  const { db, runAsTenant } = context;
  const tenantId = overrides.tenantId ?? context.tenantId;
  const isAdmin = roleSlug === SYSTEM_ROLE_SLUGS.ADMIN;

  return runAsTenant(tenantId, async () => {
    const user = await createUserFactory(db)
      .withCredentials({ password: TENANT_USER_LIMIT_TEST_PASSWORD })
      .create({ tenantId, roleSlug, ...overrides });

    await createSettingsFactory(db, user.id, isAdmin).create();

    return user;
  });
}

export async function arrangeSignedInUserWithRole(
  context: UserManagementTestContext,
  roleSlug: SystemRoleSlug,
  overrides: Partial<UserWithCredentials> = {},
): Promise<SignedInUser> {
  const user = await arrangeUserWithRole(context, roleSlug, overrides);

  return { user, cookie: await cookieFor(user, context.app) };
}

export async function updateTenantGlobalSetting(
  { dbAdmin, tenantId }: UserManagementTestContext,
  key: string,
  value: string | boolean,
) {
  await dbAdmin
    .update(settings)
    .set({ settings: setJsonbField(settings.settings, key, value) })
    .where(and(eq(settings.tenantId, tenantId), isNull(settings.userId)));
}

export async function updateUserSetting(
  { dbAdmin }: UserManagementTestContext,
  userId: string,
  key: string,
  value: string | boolean,
) {
  await dbAdmin
    .update(settings)
    .set({ settings: setJsonbField(settings.settings, key, value) })
    .where(eq(settings.userId, userId));
}

/** Payloads of the outbox events of one type, in the order they were published. */
export async function findOutboxPayloads<Payload>(
  { dbAdmin, tenantId }: UserManagementTestContext,
  eventClass: { name: string },
): Promise<Payload[]> {
  const events = await dbAdmin
    .select({ payload: outboxEvents.payload })
    .from(outboxEvents)
    .where(and(eq(outboxEvents.tenantId, tenantId), eq(outboxEvents.eventType, eventClass.name)))
    .orderBy(outboxEvents.createdAt);

  return events.map(({ payload }) => payload as Payload);
}
