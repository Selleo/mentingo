import request from "supertest";
import { match } from "ts-pattern";

import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { createE2ETest } from "../create-e2e-test";
import { createSettingsFactory } from "../factory/settings.factory";
import { createUserFactory, type UserWithCredentials } from "../factory/user.factory";

import { cookieFor, truncateTables } from "./test-helpers";

import type { INestApplication, Provider } from "@nestjs/common";
import type { DatabasePg } from "src/common";
import type { GlobalSettingsJSONContentSchema } from "src/settings/schemas/settings.schema";

export const SETTINGS_ACTORS = {
  ADMIN: "admin",
  STUDENT: "student",
} as const;

export type SettingsActor = (typeof SETTINGS_ACTORS)[keyof typeof SETTINGS_ACTORS];

export type ArrangedSettingsActor = {
  user: UserWithCredentials;
  cookie: string;
};

export type SettingsE2EContext = {
  app: INestApplication;
  db: DatabasePg;
  dbAdmin: DatabasePg;
  withinDefaultTenant: <T>(work: () => Promise<T>) => Promise<T>;
};

const SETTINGS_ACTOR_PASSWORD = "Password123@@";

const SETTINGS_E2E_TABLES = [
  "form_field_answers",
  "form_fields",
  "forms",
  "settings",
  "installation_settings",
] as const;

/** Boots the API with RLS enforced through the restricted app role for settings specs. */
export async function createSettingsE2EContext(
  customProviders: Provider[] = [],
): Promise<SettingsE2EContext> {
  const { app, defaultTenantId, runAsTenant } = await createE2ETest({
    useDbProxy: true,
    customProviders,
  });

  return {
    app,
    db: app.get(DB),
    dbAdmin: app.get(DB_ADMIN),
    withinDefaultTenant: (work) => runAsTenant(defaultTenantId, work),
  };
}

export async function truncateSettingsTables({ dbAdmin }: SettingsE2EContext) {
  await truncateTables(dbAdmin, [...SETTINGS_E2E_TABLES]);
}

export async function arrangeGlobalSettings(context: SettingsE2EContext) {
  await truncateSettingsTables(context);
  await context.withinDefaultTenant(() => createSettingsFactory(context.db, null).create());
}

export async function arrangeSettingsActor(
  context: SettingsE2EContext,
  actor: SettingsActor,
): Promise<ArrangedSettingsActor> {
  const { app, db, withinDefaultTenant } = context;
  const userFactory = createUserFactory(db).withCredentials({ password: SETTINGS_ACTOR_PASSWORD });

  const user = await withinDefaultTenant(() =>
    match(actor)
      .with(SETTINGS_ACTORS.ADMIN, () => userFactory.withAdminSettings(db).create())
      .with(SETTINGS_ACTORS.STUDENT, () => userFactory.withUserSettings(db).create())
      .exhaustive(),
  );

  return { user, cookie: await cookieFor(user, app) };
}

export async function fetchPublicGlobalSettings({
  app,
}: SettingsE2EContext): Promise<GlobalSettingsJSONContentSchema> {
  const response = await request(app.getHttpServer()).get("/api/settings/global").expect(200);

  return response.body.data;
}
