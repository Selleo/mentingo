import { DASHBOARD_WIDGET_TYPES } from "@repo/shared";
import request from "supertest";

import { EnvService } from "src/env/services/env.service";

import {
  SETTINGS_ACTORS,
  arrangeGlobalSettings,
  arrangeSettingsActor,
  createSettingsE2EContext,
  truncateSettingsTables,
  type ArrangedSettingsActor,
  type SettingsE2EContext,
} from "../../../test/helpers/settings-actors";

import {
  ADMIN_NOTIFICATION_TOGGLES,
  DASHBOARD_LAYOUT_SCHEMA_VERSION,
  INVALID_USER_SETTINGS_UPDATES,
  STUDENT_DASHBOARD_CATALOG_TYPES,
  UPDATED_USER_LANGUAGE,
} from "./settings-user.scenarios";

import type { DashboardSettingsResponseSchema } from "src/settings/schemas/settings.schema";

describe("User settings (e2e)", () => {
  let context: SettingsE2EContext;

  const fetchUserSettings = async ({ cookie }: ArrangedSettingsActor) => {
    const response = await request(context.app.getHttpServer())
      .get("/api/settings")
      .set("Cookie", cookie)
      .expect(200);

    return response.body.data;
  };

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

  describe("personal settings", () => {
    let student: ArrangedSettingsActor;

    beforeEach(async () => {
      student = await arrangeSettingsActor(context, SETTINGS_ACTORS.STUDENT);
    });

    it("returns the default personal settings without a dashboard layout", async () => {
      const userSettings = await fetchUserSettings(student);

      expect(userSettings).toMatchObject({ language: "en" });
      expect(userSettings).not.toHaveProperty("dashboard");
    });

    it("saves a new interface language", async () => {
      const response = await request(context.app.getHttpServer())
        .put("/api/settings")
        .set("Cookie", student.cookie)
        .send({ language: UPDATED_USER_LANGUAGE })
        .expect(200);

      expect(response.body.data).toMatchObject({ language: UPDATED_USER_LANGUAGE });
      expect(await fetchUserSettings(student)).toMatchObject({ language: UPDATED_USER_LANGUAGE });
    });

    it.each(INVALID_USER_SETTINGS_UPDATES)(
      "rejects a personal settings update where $reason",
      async ({ body }) => {
        await request(context.app.getHttpServer())
          .put("/api/settings")
          .set("Cookie", student.cookie)
          .send(body)
          .expect(400);

        expect(await fetchUserSettings(student)).toMatchObject({ language: "en" });
      },
    );
  });

  describe("admin notification preferences", () => {
    let admin: ArrangedSettingsActor;

    beforeEach(async () => {
      admin = await arrangeSettingsActor(context, SETTINGS_ACTORS.ADMIN);
    });

    it.each(ADMIN_NOTIFICATION_TOGGLES)(
      "flips $settingKey from $initialValue and back",
      async ({ endpoint, settingKey, initialValue }) => {
        const toggleNotification = () =>
          request(context.app.getHttpServer())
            .patch(endpoint)
            .set("Cookie", admin.cookie)
            .expect(200);

        const firstResponse = await toggleNotification();

        expect(firstResponse.body.data).toMatchObject({ [settingKey]: !initialValue });
        expect(await fetchUserSettings(admin)).toMatchObject({ [settingKey]: !initialValue });

        const secondResponse = await toggleNotification();

        expect(secondResponse.body.data).toMatchObject({ [settingKey]: initialValue });
      },
    );

    it("keeps notification preferences private to the admin who changed them", async () => {
      const otherAdmin = await arrangeSettingsActor(context, SETTINGS_ACTORS.ADMIN);

      await request(context.app.getHttpServer())
        .patch("/api/settings/admin/new-user-notification")
        .set("Cookie", admin.cookie)
        .expect(200);

      expect(await fetchUserSettings(otherAdmin)).toMatchObject({
        adminNewUserNotification: true,
      });
    });

    it("records whether the configuration warning was dismissed", async () => {
      const dismissConfigWarning = (dismissed: boolean) =>
        request(context.app.getHttpServer())
          .patch("/api/settings/admin/config-warning-dismissed")
          .set("Cookie", admin.cookie)
          .send({ dismissed })
          .expect(200);

      await dismissConfigWarning(true);
      expect(await fetchUserSettings(admin)).toMatchObject({ configWarningDismissed: true });

      await dismissConfigWarning(false);
      expect(await fetchUserSettings(admin)).toMatchObject({ configWarningDismissed: false });
    });
  });

  describe("dashboard layout", () => {
    let student: ArrangedSettingsActor;
    let aiConfiguredSpy: jest.SpyInstance;

    const fetchDashboard = async (): Promise<DashboardSettingsResponseSchema> => {
      const response = await request(context.app.getHttpServer())
        .get("/api/settings/dashboard")
        .set("Cookie", student.cookie)
        .expect(200);

      return response.body.data;
    };

    const arrangeReorderedDashboard = async (defaultDashboard: DashboardSettingsResponseSchema) => {
      const response = await request(context.app.getHttpServer())
        .put("/api/settings/dashboard")
        .set("Cookie", student.cookie)
        .send({
          expectedRevision: defaultDashboard.layout.revision,
          widgets: [...defaultDashboard.layout.widgets].reverse(),
        })
        .expect(200);

      return response.body.data as DashboardSettingsResponseSchema;
    };

    beforeEach(async () => {
      aiConfiguredSpy = jest
        .spyOn(context.app.get(EnvService), "getAIConfigured")
        .mockResolvedValue({ enabled: true });

      student = await arrangeSettingsActor(context, SETTINGS_ACTORS.STUDENT);
    });

    afterEach(() => {
      aiConfiguredSpy.mockRestore();
    });

    it("lists the dashboard widgets available to a student", async () => {
      const { catalog } = await fetchDashboard();

      expect(catalog.map(({ type }) => type)).toEqual(STUDENT_DASHBOARD_CATALOG_TYPES);
    });

    it("starts a student on the role default layout", async () => {
      const { layout } = await fetchDashboard();

      expect(layout).toMatchObject({
        schemaVersion: DASHBOARD_LAYOUT_SCHEMA_VERSION,
        revision: 0,
        widgets: [{ type: DASHBOARD_WIDGET_TYPES.CONTINUE_LEARNING }, ...layout.widgets.slice(1)],
      });
    });

    it("saves a reordered layout as the next revision", async () => {
      const defaultDashboard = await fetchDashboard();

      const savedDashboard = await arrangeReorderedDashboard(defaultDashboard);

      expect(savedDashboard.layout).toEqual({
        schemaVersion: DASHBOARD_LAYOUT_SCHEMA_VERSION,
        revision: 1,
        widgets: [...defaultDashboard.layout.widgets].reverse(),
      });
      expect((await fetchDashboard()).layout).toEqual(savedDashboard.layout);
    });

    it("restores the role default layout as the next revision on reset", async () => {
      const defaultDashboard = await fetchDashboard();
      const reorderedDashboard = await arrangeReorderedDashboard(defaultDashboard);

      const response = await request(context.app.getHttpServer())
        .post("/api/settings/dashboard/reset")
        .set("Cookie", student.cookie)
        .send({ expectedRevision: reorderedDashboard.layout.revision })
        .expect(201);

      expect(response.body.data.layout).toEqual({
        ...defaultDashboard.layout,
        revision: 2,
      });
    });

    it("rejects a reset based on a stale layout revision", async () => {
      const defaultDashboard = await fetchDashboard();
      const reorderedDashboard = await arrangeReorderedDashboard(defaultDashboard);

      const response = await request(context.app.getHttpServer())
        .post("/api/settings/dashboard/reset")
        .set("Cookie", student.cookie)
        .send({ expectedRevision: defaultDashboard.layout.revision })
        .expect(409);

      expect(response.body).toMatchObject({ message: "dashboardHome.error.staleLayout" });
      expect((await fetchDashboard()).layout).toEqual(reorderedDashboard.layout);
    });
  });
});
