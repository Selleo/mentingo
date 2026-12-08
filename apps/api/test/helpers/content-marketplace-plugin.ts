import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { setTimeout as delay } from "node:timers/promises";

import { Value } from "@sinclair/typebox/value";

import { CONTENT_MARKETPLACE_ENV } from "src/content-marketplace/content-marketplace.constants";
import { contentMarketplaceAnalyticsEventSchema } from "src/content-marketplace/schemas/content-marketplace.schema";
import { EnvService } from "src/env/services/env.service";

import { createSecretFactory } from "../factory/secret.factory";

import type { INestApplication } from "@nestjs/common";
import type { ContentMarketplaceListing } from "src/content-marketplace/schemas/content-marketplace.schema";

const MARKETPLACE_API_PREFIX = "/marketplace/v1";
const MARKETPLACE_TEST_API_KEY = "test-marketplace-key";
const MARKETPLACE_REQUEST_WAIT_MS = 15_000;
const MARKETPLACE_REQUEST_POLL_MS = 100;

export const FAKE_MARKETPLACE_METHODS = {
  GET: "GET",
  POST: "POST",
} as const;

export type FakeMarketplaceMethod =
  (typeof FAKE_MARKETPLACE_METHODS)[keyof typeof FAKE_MARKETPLACE_METHODS];

export type FakeMarketplaceReply =
  | { status: number; json: unknown }
  | { status: number; bytes: Buffer; contentType: string };

export type FakeMarketplaceRequest = {
  method: string;
  path: string;
  authorization: string | undefined;
  tenantId: string | undefined;
  body: unknown;
};

type FakeMarketplaceRoute = (requestBody: unknown) => FakeMarketplaceReply;

export type FakeContentMarketplace = Awaited<ReturnType<typeof startFakeContentMarketplace>>;

const ENABLED_CONFIGURATION = { capabilities: { contentMarketplace: { enabled: true } } };

const toRouteKey = (method: string, pathname: string) => `${method} ${pathname}`;

const readJsonBody = async (incoming: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];
  for await (const chunk of incoming) chunks.push(Buffer.from(chunk));

  const text = Buffer.concat(chunks).toString("utf8");

  return text ? JSON.parse(text) : undefined;
};

const writeReply = (outgoing: ServerResponse, reply: FakeMarketplaceReply) => {
  if ("bytes" in reply) {
    outgoing.writeHead(reply.status, {
      "content-type": reply.contentType,
      "content-length": reply.bytes.length,
    });
    outgoing.end(reply.bytes);

    return;
  }

  outgoing.writeHead(reply.status, { "content-type": "application/json" });
  outgoing.end(JSON.stringify(reply.json));
};

/** Accepts a well-formed analytics event the way the plugin does, echoing its ID as the receipt. */
const acceptAnalyticsEvent: FakeMarketplaceRoute = (requestBody) =>
  Value.Check(contentMarketplaceAnalyticsEventSchema, requestBody)
    ? { status: 200, json: { eventId: requestBody.id, duplicate: false } }
    : { status: 400, json: { error: "invalid_event" } };

/**
 * Serves the content marketplace plugin's tenant API on a local port. Routes answer what the test
 * registered with `respondTo` (paths without the `/marketplace/v1` prefix or query); anything else
 * is a 404. Every request is recorded with its query, headers and JSON body.
 */
export async function startFakeContentMarketplace() {
  const routes = new Map<string, FakeMarketplaceRoute>();
  const requests: FakeMarketplaceRequest[] = [];

  const registerDefaultRoutes = () => {
    routes.set(toRouteKey(FAKE_MARKETPLACE_METHODS.GET, "/configuration"), () => ({
      status: 200,
      json: ENABLED_CONFIGURATION,
    }));
    routes.set(toRouteKey(FAKE_MARKETPLACE_METHODS.POST, "/events"), acceptAnalyticsEvent);
  };

  const server = createServer(async (incoming, outgoing) => {
    const url = new URL(incoming.url ?? "/", "http://fake-marketplace.local");
    const pathname = url.pathname.replace(MARKETPLACE_API_PREFIX, "");
    const method = incoming.method ?? FAKE_MARKETPLACE_METHODS.GET;
    const body = await readJsonBody(incoming);

    requests.push({
      method,
      path: `${pathname}${url.search}`,
      authorization: incoming.headers.authorization,
      tenantId: incoming.headers["x-tenant-id"]?.toString(),
      body,
    });

    const route = routes.get(toRouteKey(method, pathname));

    writeReply(outgoing, route ? route(body) : { status: 404, json: { error: "not_found" } });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Fake marketplace has no address");

  registerDefaultRoutes();

  const respondTo = (
    method: FakeMarketplaceMethod,
    pathname: string,
    reply: FakeMarketplaceReply,
  ) => routes.set(toRouteKey(method, pathname), () => reply);

  const findRequests = (method: FakeMarketplaceMethod, pathname: string) =>
    requests.filter(
      (recorded) => recorded.method === method && recorded.path.split("?")[0] === pathname,
    );

  return {
    origin: `http://127.0.0.1:${address.port}`,
    apiKey: MARKETPLACE_TEST_API_KEY,
    requests,

    respondTo,

    disableMarketplace() {
      respondTo(FAKE_MARKETPLACE_METHODS.GET, "/configuration", {
        status: 200,
        json: { capabilities: { contentMarketplace: { enabled: false } } },
      });
    },

    findRequests,

    /** Analytics events are delivered by a BullMQ worker, so they arrive some time after the trigger. */
    async waitForAnalyticsEvents(count: number) {
      const deadline = Date.now() + MARKETPLACE_REQUEST_WAIT_MS;

      while (Date.now() < deadline) {
        const events = findRequests(FAKE_MARKETPLACE_METHODS.POST, "/events");
        if (events.length >= count) return events.map((recorded) => recorded.body);

        await delay(MARKETPLACE_REQUEST_POLL_MS);
      }

      throw new Error(`Timed out waiting for ${count} content marketplace analytics events`);
    },

    reset() {
      routes.clear();
      requests.length = 0;
      registerDefaultRoutes();
    },

    close() {
      return new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}

/** Saves the fake plugin as the tenant's marketplace connection; call inside the tenant's context. */
export async function connectTenantToMarketplace(
  app: INestApplication,
  marketplace: FakeContentMarketplace,
) {
  const secretFactory = createSecretFactory(app.get(EnvService));

  await secretFactory.create({ name: CONTENT_MARKETPLACE_ENV.BASE_URL, value: marketplace.origin });
  await secretFactory.create({ name: CONTENT_MARKETPLACE_ENV.API_KEY, value: marketplace.apiKey });
}

export function buildMarketplaceListing(
  overrides: Partial<ContentMarketplaceListing> = {},
): ContentMarketplaceListing {
  return {
    id: randomUUID(),
    title: "Workplace safety basics",
    description: "Everyday safety habits for every team.",
    locales: ["en"],
    hasThumbnail: true,
    versionId: randomUUID(),
    metadata: { category: "Safety", durationMinutes: 30, lessonCount: 3 },
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}
