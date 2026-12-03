import request from "supertest";

import {
  SETTINGS_ACTORS,
  arrangeGlobalSettings,
  arrangeSettingsActor,
  createSettingsE2EContext,
  fetchPublicGlobalSettings,
  truncateSettingsTables,
  type ArrangedSettingsActor,
  type SettingsE2EContext,
} from "../../../test/helpers/settings-actors";

import {
  CONTENT_MODULE_SETTINGS,
  UNKNOWN_CONTENT_MODULE_SETTING,
} from "./settings-content-modules.scenarios";

describe("Content module settings (e2e)", () => {
  let context: SettingsE2EContext;
  let admin: ArrangedSettingsActor;

  const patchContentModuleSetting = (module: string, setting: string) =>
    request(context.app.getHttpServer())
      .patch(`/api/settings/admin/${module}/${setting}`)
      .set("Cookie", admin.cookie);

  beforeAll(async () => {
    context = await createSettingsE2EContext();
  });

  beforeEach(async () => {
    await arrangeGlobalSettings(context);
    admin = await arrangeSettingsActor(context, SETTINGS_ACTORS.ADMIN);
  });

  afterEach(async () => {
    await truncateSettingsTables(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  it.each(CONTENT_MODULE_SETTINGS)(
    "enables and disables the $module module",
    async ({ module, enabledSetting }) => {
      const enableResponse = await patchContentModuleSetting(module, enabledSetting).expect(200);

      expect(enableResponse.body.data).toMatchObject({ [enabledSetting]: true });
      expect(await fetchPublicGlobalSettings(context)).toMatchObject({ [enabledSetting]: true });

      const disableResponse = await patchContentModuleSetting(module, enabledSetting).expect(200);

      expect(disableResponse.body.data).toMatchObject({ [enabledSetting]: false });
    },
  );

  it.each(CONTENT_MODULE_SETTINGS)(
    "rejects changing $accessibilitySetting while the $module module is disabled",
    async ({ module, accessibilitySetting, moduleDisabledError }) => {
      const response = await patchContentModuleSetting(module, accessibilitySetting).expect(400);

      expect(response.body).toMatchObject({ message: moduleDisabledError });
      expect(await fetchPublicGlobalSettings(context)).toMatchObject({
        [accessibilitySetting]: false,
      });
    },
  );

  it.each(CONTENT_MODULE_SETTINGS)(
    "toggles $accessibilitySetting once the $module module is enabled",
    async ({ module, enabledSetting, accessibilitySetting }) => {
      await patchContentModuleSetting(module, enabledSetting).expect(200);

      const response = await patchContentModuleSetting(module, accessibilitySetting).expect(200);

      expect(response.body.data).toMatchObject({
        [enabledSetting]: true,
        [accessibilitySetting]: true,
      });
      expect(await fetchPublicGlobalSettings(context)).toMatchObject({
        [accessibilitySetting]: true,
      });
    },
  );

  it.each(CONTENT_MODULE_SETTINGS)(
    "rejects a setting the $module module does not define",
    async ({ module }) => {
      const settingsBefore = await fetchPublicGlobalSettings(context);

      await patchContentModuleSetting(module, UNKNOWN_CONTENT_MODULE_SETTING).expect(400);

      expect(await fetchPublicGlobalSettings(context)).toEqual(settingsBefore);
    },
  );
});
