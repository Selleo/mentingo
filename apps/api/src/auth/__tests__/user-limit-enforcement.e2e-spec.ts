import { AUTH_ERROR_KEYS, AUTH_TOKEN_PURPOSE, requireDefined } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";

import { getOAuthLoginErrorKey } from "src/auth/oauth/oauth-login-error.utils";
import { SessionService } from "src/auth/session/session.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { users } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import {
  arrangeTenantWithActiveUsers,
  resetTenantUserLimit,
  setTenantUserLimit,
  TENANT_USER_LIMIT_TEST_PASSWORD,
} from "../../../test/helpers/tenant-user-limit";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import { AuthService } from "../auth.service";
import { UserLimitExceededException } from "../session/user-limit-exceeded.exception";

import type { TenantUserLimitTestContext } from "../../../test/helpers/tenant-user-limit";
import type { INestApplication } from "@nestjs/common";
import type { UserWithCredentials } from "test/factory/user.factory";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const PASSED = new Date(Date.now() - ONE_DAY_MS).toISOString();
const AHEAD = new Date(Date.now() + ONE_DAY_MS).toISOString();
const ACTIVE_USERS = 4;
const OVER_LIMIT = { maxUsers: 2, maxUsersOverflowPercentage: 10, userLimitEnforcedFrom: PASSED };

const ALLOWED_SCENARIOS = [
  { behaviour: "no date was set", limit: { ...OVER_LIMIT, userLimitEnforcedFrom: null } },
  { behaviour: "the date is still ahead", limit: { ...OVER_LIMIT, userLimitEnforcedFrom: AHEAD } },
  { behaviour: "the users fit the limit", limit: { ...OVER_LIMIT, maxUsers: ACTIVE_USERS } },
  {
    behaviour: "the users fit the overflow",
    limit: { ...OVER_LIMIT, maxUsers: 3, maxUsersOverflowPercentage: 34 },
  },
  { behaviour: "the tenant has no limit", limit: { ...OVER_LIMIT, maxUsers: null } },
];

describe("User limit enforcement (e2e)", () => {
  let app: INestApplication;
  let context: TenantUserLimitTestContext;

  beforeAll(async () => {
    const e2eTest = await createE2ETest({ useDbProxy: true });
    app = e2eTest.app;
    context = {
      app,
      db: app.get(DB),
      dbAdmin: app.get(DB_ADMIN),
      tenantId: e2eTest.defaultTenantId,
      runAsTenant: e2eTest.runAsTenant,
    };
  });

  const resetTenant = async () => {
    await context.runAsTenant(context.tenantId, () =>
      truncateAllTables(context.dbAdmin, context.db),
    );
    await resetTenantUserLimit(context);
  };

  beforeEach(resetTenant);

  afterAll(async () => {
    await resetTenant();
    await app.close();
  });

  const signIn = ({ email }: UserWithCredentials) =>
    request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ email, password: TENANT_USER_LIMIT_TEST_PASSWORD });
  const useSession = (cookie: string) =>
    request(app.getHttpServer()).get("/api/auth/current-user").set("Cookie", cookie);

  const arrangeSignedInStudent = async () => {
    const { admin, students } = await arrangeTenantWithActiveUsers(context, ACTIVE_USERS);

    return { admin, students, cookie: await cookieFor(students[0], app) };
  };

  it("keeps everyone but admins out, signed in or not", async () => {
    const { admin, students, cookie } = await arrangeSignedInStudent();

    await setTenantUserLimit(context, OVER_LIMIT);

    const [newSignIn, existingSession] = [await signIn(students[0]), await useSession(cookie)];

    expect(newSignIn).toMatchObject({
      status: 403,
      body: { message: AUTH_ERROR_KEYS.USER_LIMIT_EXCEEDED },
    });
    expect(newSignIn.headers["set-cookie"]).toBeUndefined();
    expect(existingSession).toMatchObject({
      status: 403,
      body: { message: AUTH_ERROR_KEYS.USER_LIMIT_EXCEEDED },
    });
    await useSession(admin.cookie).expect(200);
    await signIn(admin.user).expect(201);
  });

  it("refuses new tokens, whatever way of signing in asks for them", async () => {
    const { students } = await arrangeSignedInStudent();

    await setTenantUserLimit(context, OVER_LIMIT);

    await expect(
      context.runAsTenant(context.tenantId, () => app.get(AuthService).getTokens(students[0])),
    ).rejects.toThrow(AUTH_ERROR_KEYS.USER_LIMIT_EXCEEDED);
  });

  it("stops credentials made from a session, such as course content links", async () => {
    const { students, cookie } = await arrangeSignedInStudent();
    const token = requireDefined(cookie.match(/access_token=([^;]+)/)?.[1], "access token");
    const sessionService = app.get(SessionService);
    const actor = await sessionService.verifySessionToken(token, AUTH_TOKEN_PURPOSE.ACCESS);

    await expect(sessionService.assertDerivedSessionAssurance(actor)).resolves.toBeUndefined();
    await setTenantUserLimit(context, OVER_LIMIT);

    expect(actor.userId).toBe(students[0].id);
    await expect(sessionService.assertDerivedSessionAssurance(actor)).rejects.toThrow(
      AUTH_ERROR_KEYS.USER_LIMIT_EXCEEDED,
    );
  });

  it("lets a kept-out person log out", async () => {
    const { cookie } = await arrangeSignedInStudent();

    await setTenantUserLimit(context, OVER_LIMIT);

    await request(app.getHttpServer()).post("/api/auth/logout").set("Cookie", cookie).expect(201);
  });

  it.each(ALLOWED_SCENARIOS)("lets everyone in while $behaviour", async ({ limit }) => {
    const { students, cookie } = await arrangeSignedInStudent();

    await setTenantUserLimit(context, limit);

    await useSession(cookie).expect(200);
    await signIn(students[0]).expect(201);
  });

  it("lets everyone back in as soon as enough users are archived", async () => {
    const { students, cookie } = await arrangeSignedInStudent();

    await setTenantUserLimit(context, OVER_LIMIT);
    await useSession(cookie).expect(403);

    for (const { id } of students.slice(1))
      await context.dbAdmin.update(users).set({ archived: true }).where(eq(users.id, id));

    await useSession(cookie).expect(200);
  });

  it("explains itself on the sign-in page after a provider sign-in", () => {
    expect(getOAuthLoginErrorKey(new UserLimitExceededException(), undefined)).toBe(
      AUTH_ERROR_KEYS.USER_LIMIT_EXCEEDED,
    );
  });
});
