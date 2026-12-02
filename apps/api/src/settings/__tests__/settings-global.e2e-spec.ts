import { COURSE_STATUSES, LEADERBOARD_VISIBILITY } from "@repo/shared";
import { inArray, isNull, sql } from "drizzle-orm";
import request from "supertest";

import { chapters, settings } from "src/storage/schema";
import { settingsToJSONBuildObject } from "src/utils/settings-to-json-build-object";

import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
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
import { truncateTables } from "../../../test/helpers/test-helpers";

import {
  BRANDED_TENANT_MANIFEST_NAME,
  BRANDED_TENANT_SETTINGS,
  DEFAULT_LEADERBOARD_SETTINGS,
  GLOBAL_SETTING_TOGGLES,
  GLOBAL_SETTING_VALUE_UPDATES,
  INVALID_GLOBAL_SETTING_UPDATES,
  SETTINGS_IMAGE_ASSETS,
  UNFEATURABLE_COURSES,
} from "./settings-global.scenarios";

const COURSE_TABLES = ["chapters", "courses", "categories"] as const;

describe("Global settings (e2e)", () => {
  let context: SettingsE2EContext;
  let admin: ArrangedSettingsActor;

  const patchAsAdmin = (endpoint: string) =>
    request(context.app.getHttpServer()).patch(endpoint).set("Cookie", admin.cookie);

  const overrideGlobalSettings = (overrides: Record<string, unknown>) =>
    context.withinDefaultTenant(() =>
      context.db
        .update(settings)
        .set({
          settings: sql`${settings.settings} || ${settingsToJSONBuildObject(overrides)}::jsonb`,
        })
        .where(isNull(settings.userId)),
    );

  const removeGlobalSettingKeys = (settingKeys: readonly string[]) =>
    context.withinDefaultTenant(() =>
      context.db
        .update(settings)
        .set({
          settings: settingKeys.reduce(
            (remainingSettings, settingKey) => sql`${remainingSettings} - ${settingKey}::text`,
            sql`${settings.settings}`,
          ),
        })
        .where(isNull(settings.userId)),
    );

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

  describe("public global settings", () => {
    it("serves the tenant's global settings to anonymous visitors", async () => {
      expect(await fetchPublicGlobalSettings(context)).toMatchObject({
        learningPathsEnabled: true,
        unregisteredUserCoursesAccessibility: false,
        ...DEFAULT_LEADERBOARD_SETTINGS,
      });
    });

    it("serves versioned image URLs for configured branding assets", async () => {
      await overrideGlobalSettings(
        Object.fromEntries(
          SETTINGS_IMAGE_ASSETS.map(({ settingKey, storageKey }) => [settingKey, storageKey]),
        ),
      );

      expect(await fetchPublicGlobalSettings(context)).toMatchObject(
        Object.fromEntries(
          SETTINGS_IMAGE_ASSETS.map(({ settingKey, storageKey, imagePath }) => [
            settingKey,
            `${imagePath}?v=${encodeURIComponent(storageKey)}`,
          ]),
        ),
      );
    });

    it("falls back to closed, disabled leaderboards for tenants without leaderboard settings", async () => {
      await removeGlobalSettingKeys(Object.keys(DEFAULT_LEADERBOARD_SETTINGS));

      expect(await fetchPublicGlobalSettings(context)).toMatchObject(DEFAULT_LEADERBOARD_SETTINGS);
    });

    it("serves a tenant-branded PWA manifest", async () => {
      await overrideGlobalSettings(BRANDED_TENANT_SETTINGS);
      const simpleLogoUrl = `/api/settings/platform-simple-logo/image?v=${encodeURIComponent(
        BRANDED_TENANT_SETTINGS.platformSimpleLogoS3Key,
      )}`;

      const response = await request(context.app.getHttpServer())
        .get("/api/settings/manifest.webmanifest")
        .expect("Content-Type", /application\/manifest\+json/)
        .expect("Cache-Control", "no-store")
        .expect(200);

      expect(response.body).toEqual({
        name: BRANDED_TENANT_MANIFEST_NAME,
        short_name: BRANDED_TENANT_MANIFEST_NAME,
        theme_color: BRANDED_TENANT_SETTINGS.primaryColor,
        background_color: BRANDED_TENANT_SETTINGS.contrastColor,
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        icons: [
          { src: `${simpleLogoUrl}&quality=192w`, sizes: "192x192", type: "image/webp" },
          { src: `${simpleLogoUrl}&quality=512w`, sizes: "512x512", type: "image/webp" },
        ],
      });
    });
  });

  describe("admin updates", () => {
    it.each(GLOBAL_SETTING_TOGGLES)(
      "flips $settingKey from $initialValue and back",
      async ({ endpoint, settingKey, initialValue }) => {
        const firstResponse = await patchAsAdmin(endpoint).expect(200);

        expect(firstResponse.body.data).toMatchObject({ [settingKey]: !initialValue });
        expect(await fetchPublicGlobalSettings(context)).toMatchObject({
          [settingKey]: !initialValue,
        });

        const secondResponse = await patchAsAdmin(endpoint).expect(200);

        expect(secondResponse.body.data).toMatchObject({ [settingKey]: initialValue });
      },
    );

    it.each(GLOBAL_SETTING_TOGGLES)(
      "keeps both flips when $settingKey is toggled twice at once",
      async ({ endpoint, settingKey, initialValue }) => {
        await Promise.all([patchAsAdmin(endpoint).expect(200), patchAsAdmin(endpoint).expect(200)]);

        expect(await fetchPublicGlobalSettings(context)).toMatchObject({
          [settingKey]: initialValue,
        });
      },
    );

    it.each(GLOBAL_SETTING_VALUE_UPDATES)(
      "saves $description",
      async ({ endpoint, body, expectedSettings }) => {
        const response = await patchAsAdmin(endpoint).send(body).expect(200);

        expect(response.body.data).toMatchObject(expectedSettings);
        expect(await fetchPublicGlobalSettings(context)).toMatchObject(expectedSettings);
      },
    );

    it.each(INVALID_GLOBAL_SETTING_UPDATES)(
      "rejects an update where $reason without changing global settings",
      async ({ endpoint, body }) => {
        const settingsBefore = await fetchPublicGlobalSettings(context);

        await patchAsAdmin(endpoint).send(body).expect(400);

        expect(await fetchPublicGlobalSettings(context)).toEqual(settingsBefore);
      },
    );

    it("keeps the leaderboard visibility when only enabling leaderboards", async () => {
      await patchAsAdmin("/api/settings/admin/leaderboards")
        .send({ leaderboardVisibility: LEADERBOARD_VISIBILITY.PUBLIC })
        .expect(200);

      const response = await patchAsAdmin("/api/settings/admin/leaderboards")
        .send({ leaderboardsEnabled: true })
        .expect(200);

      const expectedLeaderboardSettings = {
        leaderboardsEnabled: true,
        leaderboardVisibility: LEADERBOARD_VISIBILITY.PUBLIC,
      };
      expect(response.body.data).toMatchObject(expectedLeaderboardSettings);
      expect(await fetchPublicGlobalSettings(context)).toMatchObject(expectedLeaderboardSettings);
    });

    it("keeps the calendar enabled when an admin toggles it", async () => {
      const firstResponse = await patchAsAdmin("/api/settings/admin/calendar").expect(200);
      const secondResponse = await patchAsAdmin("/api/settings/admin/calendar").expect(200);

      const expectedCalendarSettings = { calendarEnabled: true, liveTrainingEnabled: false };
      expect(firstResponse.body.data).toMatchObject(expectedCalendarSettings);
      expect(secondResponse.body.data).toMatchObject(expectedCalendarSettings);
    });

    it("keeps live training enabled when an admin toggles the calendar", async () => {
      await patchAsAdmin("/api/settings/admin/live-training").expect(200);

      const response = await patchAsAdmin("/api/settings/admin/calendar").expect(200);

      expect(response.body.data).toMatchObject({
        calendarEnabled: true,
        liveTrainingEnabled: true,
      });
    });

    it("no longer exposes the removed SSO enforcement toggle", async () => {
      await patchAsAdmin("/api/settings/admin/enforce-sso").expect(404);
    });
  });

  describe("course-dependent settings", () => {
    const arrangeCourse = (
      overrides: Parameters<ReturnType<typeof createCourseFactory>["create"]>[0],
    ) =>
      context.withinDefaultTenant(() =>
        createCourseFactory(context.db).create({ authorId: admin.user.id, ...overrides }),
      );

    beforeEach(async () => {
      await truncateTables(context.dbAdmin, [...COURSE_TABLES]);
    });

    afterEach(async () => {
      await truncateTables(context.dbAdmin, [...COURSE_TABLES]);
    });

    it("sets and clears a published featured course", async () => {
      const course = await arrangeCourse({ status: COURSE_STATUSES.PUBLISHED });

      const setResponse = await patchAsAdmin("/api/settings/admin/featured-course")
        .send({ featuredCourseId: course.id })
        .expect(200);

      expect(setResponse.body.data).toMatchObject({ featuredCourseId: course.id });

      const clearResponse = await patchAsAdmin("/api/settings/admin/featured-course")
        .send({ featuredCourseId: null })
        .expect(200);

      expect(clearResponse.body.data).toMatchObject({ featuredCourseId: null });
    });

    it.each(UNFEATURABLE_COURSES)(
      "refuses to feature $description",
      async ({ courseOverrides }) => {
        const course = await arrangeCourse(courseOverrides);

        await patchAsAdmin("/api/settings/admin/featured-course")
          .send({ featuredCourseId: course.id })
          .expect(400);

        expect(await fetchPublicGlobalSettings(context)).toMatchObject({ featuredCourseId: null });
      },
    );

    it("withdraws public chapters of free courses when visitor course access is turned off", async () => {
      await overrideGlobalSettings({ unregisteredUserCoursesAccessibility: true });
      const freeCourse = await arrangeCourse({ priceInCents: 0, chapterCount: 1 });
      const paidCourse = await arrangeCourse({ priceInCents: 1200, chapterCount: 1 });
      const [freeCoursePublicChapter, paidCourseFreemiumChapter] =
        await context.withinDefaultTenant(() =>
          Promise.all(
            [freeCourse, paidCourse].map((course) =>
              createChapterFactory(context.db).create({
                authorId: admin.user.id,
                courseId: course.id,
                isFreemium: true,
              }),
            ),
          ),
        );

      await patchAsAdmin("/api/settings/admin/unregistered-user-courses-accessibility").expect(200);

      const storedChapters = await context.withinDefaultTenant(() =>
        context.db
          .select({ id: chapters.id, isFreemium: chapters.isFreemium })
          .from(chapters)
          .where(inArray(chapters.id, [freeCoursePublicChapter.id, paidCourseFreemiumChapter.id])),
      );

      expect(storedChapters).toEqual(
        expect.arrayContaining([
          { id: freeCoursePublicChapter.id, isFreemium: false },
          { id: paidCourseFreemiumChapter.id, isFreemium: true },
        ]),
      );
    });
  });
});
