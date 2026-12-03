import request from "supertest";

import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { cookieFor, truncateTables } from "../../../test/helpers/test-helpers";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg } from "src/common";

describe("Statistics access (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let withinDefaultTenant: <T>(work: () => Promise<T>) => Promise<T>;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true });
    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    withinDefaultTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, ["settings"]);
    await withinDefaultTenant(() => createSettingsFactory(db, null).create());
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, ["settings"]);
  });

  afterAll(async () => {
    await app.close();
  });

  it("denies a trainer their own learner statistics without statistics.read_self", async () => {
    const trainer = await withinDefaultTenant(() =>
      createUserFactory(db)
        .withCredentials({ password: "Password123@@" })
        .withTrainerSettings(db)
        .create(),
    );

    await request(app.getHttpServer())
      .get("/api/statistics/user-stats")
      .query({ language: "en" })
      .set("Cookie", await cookieFor(trainer, app))
      .expect(403);
  });
});
