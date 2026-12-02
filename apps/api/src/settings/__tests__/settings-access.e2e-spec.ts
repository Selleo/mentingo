import request from "supertest";

import {
  SETTINGS_ACTORS,
  arrangeGlobalSettings,
  arrangeSettingsActor,
  createSettingsE2EContext,
  truncateSettingsTables,
  type SettingsE2EContext,
} from "../../../test/helpers/settings-actors";

import {
  ADMIN_ONLY_SETTINGS_ENDPOINTS,
  PUBLIC_SETTINGS_ENDPOINTS,
  SELF_SETTINGS_ENDPOINTS,
} from "./settings-access.scenarios";

describe("Settings access (e2e)", () => {
  let context: SettingsE2EContext;

  beforeAll(async () => {
    context = await createSettingsE2EContext();
  });

  beforeEach(async () => {
    await arrangeGlobalSettings(context);
  });

  afterEach(async () => {
    await truncateSettingsTables(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  it.each(ADMIN_ONLY_SETTINGS_ENDPOINTS)(
    "forbids a student from calling $method $path",
    async ({ method, path, body }) => {
      const student = await arrangeSettingsActor(context, SETTINGS_ACTORS.STUDENT);

      await request(context.app.getHttpServer())
        [method](path)
        .set("Cookie", student.cookie)
        .send(body)
        .expect(403);
    },
  );

  it.each([...ADMIN_ONLY_SETTINGS_ENDPOINTS, ...SELF_SETTINGS_ENDPOINTS])(
    "rejects an anonymous caller of $method $path",
    async ({ method, path, body }) => {
      await request(context.app.getHttpServer())[method](path).send(body).expect(401);
    },
  );

  it.each(PUBLIC_SETTINGS_ENDPOINTS)(
    "serves $method $path to an anonymous caller",
    async ({ method, path }) => {
      await request(context.app.getHttpServer())[method](path).expect(200);
    },
  );
});
