import { faker } from "@faker-js/faker";
import { PERMISSIONS, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";

import { InstallationSigningService } from "src/integration/installation-signing.service";
import { PermissionsBackfillService } from "src/permissions/permissions-backfill.service";
import {
  installationSettings,
  permissionRuleSetPermissions,
  tenants,
  users,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { subscriptionBillingFactory } from "../../../test/factory/tenant-subscription.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { startFakeMissionControl } from "../../../test/helpers/fake-mission-control";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";

import { ROLES_WITHOUT_BILLING, UNCOUNTED_USERS } from "./tenant-subscription.scenarios";

import type { FakeMissionControl } from "../../../test/helpers/fake-mission-control";
import type { SystemRoleSlug } from "@repo/shared";

const PASSWORD = "Password123@@";

describe("Tenant subscription (e2e)", () => {
  let context: Awaited<ReturnType<typeof createE2ETest>>;
  let missionControl: FakeMissionControl;

  beforeAll(async () => {
    context = await createE2ETest({ useDbProxy: true });
    missionControl = await startFakeMissionControl();
  });

  afterAll(async () => {
    await context.app.close();
    await missionControl.close();
  });

  beforeEach(async () => {
    await truncateAllTables(context.dbAdmin, context.db);
    missionControl.received = [];
    missionControl.answer = { status: 200, body: subscriptionBillingFactory.build() };
    await context.app.get(InstallationSigningService).register(missionControl.origin);
  });

  afterEach(async () => {
    await truncateAllTables(context.dbAdmin, context.db);
  });

  const createUser = async (roleSlug: SystemRoleSlug) => {
    const user = await createUserFactory(context.db)
      .withCredentials({ password: PASSWORD })
      .create({ roleSlug, email: `${roleSlug}-${faker.string.uuid()}@example.com` });
    await createSettingsFactory(context.db, user.id, roleSlug === SYSTEM_ROLE_SLUGS.ADMIN).create();

    return user;
  };

  const signIn = async (roleSlug: SystemRoleSlug) =>
    cookieFor(await createUser(roleSlug), context.app);

  const getSubscription = (cookies = "") =>
    request(context.app.getHttpServer()).get("/api/tenant-subscription").set("Cookie", cookies);

  it("shows billing to an administrator, for the administrator's own organization", async () => {
    const cookies = await signIn(SYSTEM_ROLE_SLUGS.ADMIN);
    const response = await getSubscription(cookies).expect(200);

    expect(response.body.data).toMatchObject({ activeUsersCount: 1, subscription: { seats: 60 } });
    expect(missionControl.received).toMatchObject([
      { path: `/billing/v1/core/${context.defaultTenantId}/overview` },
    ]);
  });

  it.each(ROLES_WITHOUT_BILLING)("hides billing from the $roleSlug role", async ({ roleSlug }) => {
    await getSubscription(await signIn(roleSlug)).expect(403);

    expect(missionControl.received).toEqual([]);
  });

  it("requires signing in", async () => {
    await getSubscription().expect(401);

    expect(missionControl.received).toEqual([]);
  });

  it("gives billing to administrators of organizations created before it existed", async () => {
    const admin = await createUser(SYSTEM_ROLE_SLUGS.ADMIN);
    await context.dbAdmin
      .delete(permissionRuleSetPermissions)
      .where(eq(permissionRuleSetPermissions.permission, PERMISSIONS.SUBSCRIPTION_MANAGE));
    await getSubscription(await cookieFor(admin, context.app)).expect(403);

    await context.app.get(PermissionsBackfillService).backfillMissingPermissionsForAllTenants();

    await getSubscription(await cookieFor(admin, context.app)).expect(200);
  });

  it.each(UNCOUNTED_USERS)("does not count $description as an active user", async ({ change }) => {
    const cookies = await signIn(SYSTEM_ROLE_SLUGS.ADMIN);
    const uncounted = await createUser(SYSTEM_ROLE_SLUGS.STUDENT);
    await createUser(SYSTEM_ROLE_SLUGS.STUDENT);
    await context.dbAdmin.update(users).set(change).where(eq(users.id, uncounted.id));

    const response = await getSubscription(cookies).expect(200);

    expect(response.body.data.activeUsersCount).toBe(2);
  });

  it("does not count users of another organization", async () => {
    const cookies = await signIn(SYSTEM_ROLE_SLUGS.ADMIN);
    const [otherTenant] = await context.dbAdmin
      .insert(tenants)
      .values({ name: "Other organization", host: `https://${faker.string.uuid()}.local` })
      .returning({ id: tenants.id });
    const otherUser = await createUser(SYSTEM_ROLE_SLUGS.STUDENT);
    await context.dbAdmin
      .update(users)
      .set({ tenantId: otherTenant.id })
      .where(eq(users.id, otherUser.id));

    const response = await getSubscription(cookies).expect(200);

    expect(response.body.data.activeUsersCount).toBe(1);
  });

  it("shows no billing until Mission Control is registered", async () => {
    await context.dbAdmin.update(installationSettings).set({ missionControlOrigin: null });
    const response = await getSubscription(await signIn(SYSTEM_ROLE_SLUGS.ADMIN)).expect(200);

    expect(response.body.data).toBeNull();
    expect(missionControl.received).toEqual([]);
  });
});
