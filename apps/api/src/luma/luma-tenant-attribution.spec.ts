import { once } from "node:events";
import { createServer } from "node:http";

import { createLumaSocket } from "@mentingo/luma-sdk";
import { NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Server } from "socket.io";

import { EnvService } from "src/env/services/env.service";
import { dbAls } from "src/storage/db/db-als.store";
import { DB } from "src/storage/db/db.providers";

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
        { provide: DB, useValue: {} },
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
