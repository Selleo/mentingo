import { createServer } from "node:http";

import axios from "axios";
import request from "supertest";

import { InstallationSigningService } from "src/integration/installation-signing.service";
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

  it("sends the signed voice time request unchanged and preserves conflicts", async () => {
    const actor = await arrangeSettingsActor(context, SETTINGS_ACTORS.ADMIN);
    const input = { period: "2026-03", poolHours: 5, customerNote: "Więcej czasu" };
    const received = { body: "", proof: "" };
    const server = createServer((incoming, response) => {
      received.proof = String(incoming.headers["x-voice-proof"] ?? "");
      incoming.setEncoding("utf8");
      incoming.on("data", (chunk: string) => {
        received.body += chunk;
      });
      incoming.on("end", () => response.writeHead(409).end());
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const signer = context.app.get(InstallationSigningService);
    const signRequest = jest.spyOn(signer, "signVoiceAdminRequest");
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("Missing test server address");
      await signer.register(`http://127.0.0.1:${address.port}`);
      await request(context.app.getHttpServer())
        .post("/api/settings/voice-usage/requests")
        .set("Cookie", actor.cookie)
        .send(input)
        .expect(409);
      expect(received.proof).toMatch(/^v1\./);
      expect(signRequest).toHaveBeenCalledWith(actor.user.tenantId, "requests", received.body);
      expect(JSON.parse(received.body)).toMatchObject(input);
    } finally {
      signRequest.mockRestore();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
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
    await context.app.get(InstallationSigningService).register("http://127.0.0.1:57358");
    const requestMock = jest
      .spyOn(axios, "request")
      .mockResolvedValue({ status: 200, data: summary });
    try {
      const get = () =>
        request(context.app.getHttpServer())
          .get("/api/settings/voice-usage")
          .set("Cookie", actor.cookie)
          .expect(200);
      expect((await get()).body.data).toEqual(summary);
      await get();
      expect(requestMock).toHaveBeenCalledTimes(1);
      await invalidateVoiceUsage(actor.user.tenantId, context.app.get<RedisClient>(REDIS_CLIENT));
      requestMock.mockRejectedValueOnce(new Error("offline"));
      expect((await get()).body.data).toEqual(summary);
      requestMock.mockResolvedValueOnce({ status: 200, data: { ...summary, used: 9000 } });
      expect((await get()).body.data.used).toBe(9000);
      expect(requestMock).toHaveBeenCalledTimes(3);
      expect(requestMock).toHaveBeenCalledWith(
        expect.objectContaining({
          url: `http://127.0.0.1:57358/voice/v1/core/${actor.user.tenantId}/summary`,
          method: "GET",
          maxRedirects: 0,
        }),
      );
    } finally {
      requestMock.mockRestore();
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
