import request from "supertest";
import { match } from "ts-pattern";

import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createUserStatisticsFactory } from "../../../test/factory/user-statistics.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { truncateTables } from "../../../test/helpers/test-helpers";

import {
  ANALYTICS_SECRET_REJECTION_KINDS,
  ANALYTICS_SECRET_REJECTIONS,
  CONFIGURED_ANALYTICS_SECRET,
} from "./analytics.scenarios";

import type { AnalyticsSecretRejectionKind } from "./analytics.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg } from "src/common";

const ACTIVE_USERS_PATH = "/api/analytics/active-users";

const ANALYTICS_TABLES: Parameters<typeof truncateTables>[1] = ["user_statistics", "users"];

describe("Analytics (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  const originalAnalyticsSecret = process.env.ANALYTICS_SECRET;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, ANALYTICS_TABLES);
    process.env.ANALYTICS_SECRET = CONFIGURED_ANALYTICS_SECRET;
  });

  afterEach(async () => {
    process.env.ANALYTICS_SECRET = originalAnalyticsSecret;
    await truncateTables(dbAdmin, ANALYTICS_TABLES);
  });

  const arrangeUserWithActivity = ({ deleted = false } = {}) =>
    runInTenant(async () => {
      const user = await createUserFactory(db).create({
        deletedAt: deleted ? new Date().toISOString() : null,
      });

      await createUserStatisticsFactory(db).create({ userId: user.id });

      return user;
    });

  const arrangeUserWithoutActivity = () => runInTenant(() => createUserFactory(db).create());

  const sendActiveUsersRequestFor = (kind: AnalyticsSecretRejectionKind) => {
    const activeUsersRequest = request(app.getHttpServer()).get(ACTIVE_USERS_PATH);

    return match(kind)
      .with(ANALYTICS_SECRET_REJECTION_KINDS.MISSING_HEADER, () => activeUsersRequest)
      .with(ANALYTICS_SECRET_REJECTION_KINDS.MISMATCHED_SECRET, () =>
        activeUsersRequest.set("x-analytics-secret", "wrong-secret"),
      )
      .with(ANALYTICS_SECRET_REJECTION_KINDS.UNCONFIGURED_SECRET, () => {
        delete process.env.ANALYTICS_SECRET;

        return activeUsersRequest.set("x-analytics-secret", "");
      })
      .exhaustive();
  };

  it("counts non-deleted users that have recorded activity", async () => {
    await arrangeUserWithActivity();
    await arrangeUserWithActivity();
    await arrangeUserWithActivity({ deleted: true });
    await arrangeUserWithoutActivity();

    const response = await request(app.getHttpServer())
      .get(ACTIVE_USERS_PATH)
      .set("x-analytics-secret", CONFIGURED_ANALYTICS_SECRET)
      .expect(200);

    expect(response.body).toEqual({
      activeUsersCount: 2,
      timestamp: expect.any(String),
    });
  });

  it.each(ANALYTICS_SECRET_REJECTIONS)("rejects the request when $case", async ({ kind }) => {
    await sendActiveUsersRequestFor(kind).expect(403);
  });
});
