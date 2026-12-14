import request from "supertest";

import { REDIS_CLIENT } from "src/redis/redis.tokens";

import {
  SETTINGS_ACTORS,
  arrangeGlobalSettings,
  arrangeSettingsActor,
  createSettingsE2EContext,
  truncateSettingsTables,
  type SettingsE2EContext,
} from "../../../test/helpers/settings-actors";
import { invalidateVoiceUsage } from "../voice-usage";

import {
  ADMIN_ONLY_SETTINGS_ENDPOINTS,
  PUBLIC_SETTINGS_ENDPOINTS,
  SELF_SETTINGS_ENDPOINTS,
} from "./settings-access.scenarios";

import type { RedisClient } from "src/redis/redis.types";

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

  it("shows a cached voice-usage summary to an organization administrator", async () => {
    const actor = await arrangeSettingsActor(context, SETTINGS_ACTORS.ADMIN);
    const summary = {
      period: "2026-03",
      baseMinutes: 600,
      adjustment: 60,
      total: 39600000,
      used: 5000,
      remaining: 39595000,
      individualMinutes: 120,
      percent: 0,
      asOf: Date.now(),
    };
    const previousOrigin = process.env.VOICE_MC_ORIGIN;
    const previousSecret = process.env.VOICE_CORE_SECRET;
    process.env.VOICE_MC_ORIGIN = "https://control.test";
    process.env.VOICE_CORE_SECRET = "test".repeat(12);
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(Response.json(summary));
    try {
      const get = () =>
        request(context.app.getHttpServer())
          .get("/api/settings/voice-usage")
          .set("Cookie", actor.cookie)
          .expect(200);
      expect((await get()).body.data).toEqual(summary);
      await get();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await invalidateVoiceUsage(actor.user.tenantId, context.app.get<RedisClient>(REDIS_CLIENT));
      fetchMock.mockRejectedValueOnce(new Error("offline"));
      expect((await get()).body.data).toEqual(summary);
      fetchMock.mockResolvedValueOnce(Response.json({ ...summary, used: 9000 }));
      expect((await get()).body.data.used).toBe(9000);
      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(fetchMock).toHaveBeenCalledWith(
        `https://control.test/voice/v1/core/${actor.user.tenantId}/summary`,
        expect.objectContaining({ redirect: "error" }),
      );
    } finally {
      fetchMock.mockRestore();
      if (previousOrigin === undefined) delete process.env.VOICE_MC_ORIGIN;
      else process.env.VOICE_MC_ORIGIN = previousOrigin;
      if (previousSecret === undefined) delete process.env.VOICE_CORE_SECRET;
      else process.env.VOICE_CORE_SECRET = previousSecret;
    }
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
