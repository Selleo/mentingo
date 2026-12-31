import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";

import { createLumaSocket, DeliveryError } from "@mentingo/luma-sdk";
import { NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Server } from "socket.io";

import { EnvService } from "src/env/services/env.service";
import { InstallationSigningService } from "src/integration/installation-signing.service";
import { dbAls } from "src/storage/db/db-als.store";

import { CourseAuthoringDeliveryRepository } from "./course-authoring-delivery.repository";
import { LumaService } from "./luma.service";

import type { AddressInfo } from "node:net";

describe("Core tenant attribution on the Luma transport", () => {
  it("sends the calling tenant separately from its effective credential", async () => {
    const received: unknown[] = [];
    const server = createServer((request, response) => {
      received.push([request.headers["x-core-tenant-id"], request.headers["x-api-key"]]);
      response.writeHead(200, { "content-type": "application/json" }).end("{}");
    });
    const module = await Test.createTestingModule({
      providers: [
        LumaService,
        { provide: InstallationSigningService, useValue: {} },
        { provide: CourseAuthoringDeliveryRepository, useValue: {} },
        {
          provide: EnvService,
          useValue: {
            getEnv: async () => {
              if (dbAls.getStore()?.tenantId === "tenant-c") return { value: "override" };
              throw new NotFoundException("No override");
            },
          },
        },
      ],
    }).compile();
    const env = jest.replaceProperty(process, "env", { ...process.env });
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      process.env.LUMA_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      process.env.LUMA_API_KEY = "default";
      const request = async () =>
        (await module.get(LumaService).getLumaClient()).configuration.get();
      await Promise.all(
        ["tenant-a", "tenant-b", "tenant-c"].map((tenantId) => dbAls.run({ tenantId }, request)),
      );
      await request();
      expect(received).toHaveLength(4);
      expect(received).toEqual(
        expect.arrayContaining([
          ["tenant-a", "default"],
          ["tenant-b", "default"],
          ["tenant-c", "override"],
          [undefined, "default"],
        ]),
      );
    } finally {
      env.restore();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await module.close();
    }
  });

  it("never downgrades a denied installation or a previously bound tenant to an unsigned request", async () => {
    const calls: string[] = [];
    let status = 403;
    const bindingId = randomUUID();
    const tenantId = randomUUID();
    const sign = jest.fn().mockResolvedValue("proof");
    const find = jest.fn().mockResolvedValue(undefined);
    const server = createServer((request, response) => {
      request.resume();
      const url = request.url ?? "";
      calls.push(url);
      if (url.endsWith("/delivery/bindings")) {
        response.writeHead(status).end();
        return;
      }
      response.writeHead(200, { "content-type": "application/json" }).end("{}");
    });
    const module = await Test.createTestingModule({
      providers: [
        LumaService,
        { provide: InstallationSigningService, useValue: { signAuthoring: sign } },
        { provide: CourseAuthoringDeliveryRepository, useValue: { find } },
        { provide: EnvService, useValue: { getEnv: async () => ({ value: "shared" }) } },
      ],
    }).compile();
    const previous = jest.replaceProperty(process, "env", { ...process.env });
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      process.env.LUMA_BASE_URL = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
      await dbAls.run({ tenantId }, async () => {
        const client = await module.get(LumaService).getLumaClient();
        const open = () =>
          client.authoring.createSession({
            commandId: randomUUID(),
            courseId: randomUUID(),
            actorId: randomUUID(),
            language: "en",
            context: {},
          });
        await expect(open()).rejects.toBeInstanceOf(DeliveryError);
        expect(calls).toEqual(["/api/public/v1/authoring/delivery/bindings"]);

        // Compatibility with a server that predates enrollment only covers first contact.
        status = 404;
        await open();
        expect(calls.at(-1)).toBe("/api/public/v1/authoring/sessions");
        find.mockResolvedValue({ bindingId, groupHash: "old" });
        await expect(open()).rejects.toBeInstanceOf(DeliveryError);
        sign.mockResolvedValue(undefined);
        await expect(open()).rejects.toThrow("Missing authoring installation identity");
        expect(calls.filter((url) => url.endsWith("/sessions"))).toHaveLength(1);
      });
    } finally {
      previous.restore();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await module.close();
    }
  });

  it("includes the tenant ID in the voice connection handshake", async () => {
    const server = createServer();
    const io = new Server(server, { path: "/api/ws/socket.io" });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const client = createLumaSocket({
      baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      tenantId: "tenant-a",
      apiKey: "default",
    });
    try {
      const connected = once(io, "connection");
      client.connect();
      const [socket] = await connected;
      expect(socket.handshake.auth).toMatchObject({ tenantId: "tenant-a", apiKey: "default" });
    } finally {
      client.disconnect();
      await io.close();
    }
  });
});
