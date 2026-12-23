import { randomUUID, createHmac } from "node:crypto";
import { lookup } from "node:dns/promises";
import { createServer } from "node:http";

import { SYSTEM_ROLE_SLUGS, TENANT_STATUSES } from "@repo/shared";
import { eq, ne } from "drizzle-orm";
import request from "supertest";

import { EnvService } from "src/env/services/env.service";
import { InstallationSigningService } from "src/integration/installation-signing.service";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { InstallationSettingsRepository } from "src/storage/db/installation-settings.repository";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { tenants, secrets, outboxEvents, installationSettings } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg } from "src/common";

jest.mock("node:dns/promises", () => ({ lookup: jest.fn() }));

describe("plugin connection (e2e)", () => {
  beforeEach(() => {
    jest.mocked(lookup).mockResolvedValue([{ address: "93.184.216.34", family: 4 }] as never);
  });
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let userFactory: ReturnType<typeof createUserFactory>;
  let settingsFactory: ReturnType<typeof createSettingsFactory>;
  const password = "Password123@@";
  const uniqueTenantHost = (prefix: string) => `https://${prefix}-${randomUUID()}.local`;
  beforeAll(async () => {
    const context = await createE2ETest({ useDbProxy: true });
    app = context.app;
    db = context.db;
    dbAdmin = context.dbAdmin;
    userFactory = createUserFactory(db);
    settingsFactory = createSettingsFactory(db);
  });
  afterAll(async () => {
    if (app) await app.close();
  });
  beforeEach(async () => {
    await settingsFactory.create({ userId: null });
  });
  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });
  const createApiKey = async ({ isManaging }: { isManaging: boolean }) => {
    const admin = await userFactory
      .withCredentials({ password })
      .withAdminSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.ADMIN });
    const cookies = await cookieFor(admin, app);
    await dbAdmin.update(tenants).set({ isManaging }).where(eq(tenants.id, admin.tenantId));
    const response = await request(app.getHttpServer())
      .post("/api/integration/keys")
      .send({ name: "Test integration key" })
      .set("Cookie", cookies)
      .expect(201);
    return { admin, apiKey: response.body.data.key as string };
  };
  const register = (key: string, origin: string) =>
    request(app.getHttpServer())
      .put("/api/integration/entitlements/installation")
      .set("x-api-key", key)
      .send({ origin });

  const createStandaloneKey = async () => {
    const credentials = await createApiKey({ isManaging: false });
    // The test reset preserves tenants, including the legacy tenant from migration 0081.
    await dbAdmin.delete(tenants).where(ne(tenants.id, credentials.admin.tenantId));
    return credentials;
  };

  it("allows a standalone key to pair plugins and read usage only for its own tenant", async () => {
    const { admin, apiKey } = await createStandaloneKey();
    const http = request(app.getHttpServer());
    const discovery = () =>
      http.get("/api/integration/plugins/connection").set("X-API-Key", apiKey);
    const tenantPath = `/api/integration/tenants/${admin.tenantId}`;
    const initial = await discovery().expect(200);
    expect(initial.body.data).toMatchObject({
      canPairStandalone: true,
      canConfigurePlugins: false,
      tenants: [{ id: admin.tenantId }],
    });
    const usage = await http
      .get("/api/integration/tenants/usage")
      .set("X-API-Key", apiKey)
      .expect(200);
    expect(usage.body.data.tenants).toMatchObject([{ tenantId: admin.tenantId }]);
    await http.get(`${tenantPath}/usage-summary`).set("X-API-Key", apiKey).expect(200);
    await http.get(`${tenantPath}/integration-keys`).set("X-API-Key", apiKey).expect(404);
    const input = { baseUrl: "https://plugins.test", apiKey: randomUUID() };
    for (const plugin of ["phishing", "competencies", "content-marketplace"]) {
      const path = `${tenantPath}/plugins/${plugin}`;
      const payload = plugin === "phishing" ? { ...input, webhookSecret: randomUUID() } : input;
      await http.put(path).set("X-API-Key", apiKey).send(payload).expect(200);
      await http.delete(path).set("X-API-Key", apiKey).expect(200);
      await http.get(path).set("X-API-Key", apiKey).expect(200);
      await http
        .put(`/api/integration/tenants/${randomUUID()}/plugins/${plugin}`)
        .set("X-API-Key", apiKey)
        .send(payload)
        .expect(404);
    }
    await dbAdmin.insert(tenants).values({
      name: "Other organization",
      host: uniqueTenantHost("other"),
      status: TENANT_STATUSES.INACTIVE,
    });
    expect((await discovery().expect(200)).body.data.canPairStandalone).toBe(false);
    await http.get("/api/integration/tenants/usage").set("X-API-Key", apiKey).expect(404);
    await http
      .put(`${tenantPath}/plugins/competencies`)
      .set("X-API-Key", apiKey)
      .send(input)
      .expect(404);
  });

  it("returns contacts for the paired organization and deduplicates threshold events", async () => {
    const { admin, apiKey } = await createStandaloneKey();
    const alert = {
      eventId: randomUUID(),
      type: "entitlement.threshold_reached",
      feature: "voice_mentor",
      threshold: 80,
      usedSeconds: 80,
      totalSeconds: 100,
      occurredAt: new Date().toISOString(),
    };
    const deliver = () =>
      request(app.getHttpServer())
        .post(`/api/integration/tenants/${admin.tenantId}/entitlements/events`)
        .set("x-api-key", apiKey)
        .send(alert);
    await deliver().expect(200);
    await dbAdmin.insert(tenants).values({ name: "Other tenant", host: uniqueTenantHost("other") });
    await deliver().expect(404);
    await dbAdmin.update(tenants).set({ isManaging: true }).where(eq(tenants.id, admin.tenantId));
    await userFactory.create({ role: SYSTEM_ROLE_SLUGS.STUDENT });
    const result = await deliver().expect(200);
    expect(result.body.data.recipients).toEqual([
      { email: admin.email, language: expect.any(String) },
    ]);
    expect((await deliver().expect(200)).body).toEqual(result.body);
    expect(
      await dbAdmin
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.eventType, "VoiceThresholdEvent")),
    ).toHaveLength(1);
  });

  it("lets a sole tenant pin a custom Mission Control origin and rechecks on retry", async () => {
    const { apiKey } = await createStandaloneKey();
    const origin = "https://custom-control.test";
    await register(apiKey, "http://custom-control.test").expect(400);
    const first = await register(apiKey, origin).expect(200);
    expect(first.body.data).toEqual({
      version: 1,
      algorithm: "Ed25519",
      keyId: expect.any(String),
      publicKey: expect.any(String),
    });
    expect(first.text).not.toContain(apiKey);
    const retry = await register(apiKey, origin).expect(200);
    expect(retry.body.data).toEqual(first.body.data);
    await register(apiKey, "https://different.test").expect(409);

    const secondTenantId = randomUUID();
    await dbAdmin.insert(tenants).values({
      id: secondTenantId,
      name: "Second tenant",
      host: uniqueTenantHost("second"),
      status: TENANT_STATUSES.INACTIVE,
    });
    const denied = await register(apiKey, origin).expect(404);
    expect(denied.text).not.toContain(secondTenantId);
    expect(denied.text).not.toContain(apiKey);
    expect(denied.body.data).toBeUndefined();
    const settings = await app.get(InstallationSettingsRepository).getSettings();
    expect(settings?.origin).toBe(origin);
  });

  it("pins the managing integration origin and rejects subsequent destination changes", async () => {
    const signer = app.get(InstallationSigningService);
    const origin = "https://control.test";
    await dbAdmin.insert(tenants).values({ name: "Other tenant", host: uniqueTenantHost("other") });
    const ordinary = await createApiKey({ isManaging: false });
    await register(ordinary.apiKey, origin).expect(404);
    expect(await signer.signVoiceSession("tenant", "user", "session")).toBeUndefined();
    expect(await signer.signVoiceAdminRequest("tenant", "capacity", "")).toBeUndefined();
    const managing = await createApiKey({ isManaging: true });
    for (const invalid of [
      "http://control.test",
      "https://control.test/path",
      "https://10.1.1.1",
      "https://name@control.test",
    ]) {
      await register(managing.apiKey, invalid).expect(400);
    }
    const [first, second] = await Promise.all([
      register(managing.apiKey, origin).expect(200),
      register(managing.apiKey, "https://CONTROL.test:443/").expect(200),
    ]);
    await register(managing.apiKey, "https://different.test").expect(409);
    expect((await signer.signVoiceAdminRequest("tenant", "summary", ""))?.origin).toBe(origin);
    expect(first.body.data).toEqual({
      version: 1,
      algorithm: "Ed25519",
      keyId: expect.any(String),
      publicKey: expect.any(String),
    });
    expect(second.body.data).toEqual(first.body.data);
  });
  it("enforces a single settings row and supports an existing unregistered installation", async () => {
    await dbAdmin.insert(installationSettings).values({});
    await expect(
      dbAdmin.insert(installationSettings).values({ singleton: false }),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(dbAdmin.insert(installationSettings).values({})).rejects.toMatchObject({
      code: "23505",
    });
    const signer = app.get(InstallationSigningService);
    expect(await signer.signVoiceSession("tenant", "user", "session")).toBeUndefined();
    const identity = await signer.discovery();
    expect(await signer.signVoiceAdminRequest("tenant", "summary", "")).toBeUndefined();
    expect(await signer.register("https://control.test")).toEqual(identity);
    expect(await dbAdmin.select().from(installationSettings)).toHaveLength(1);
  });

  it("reuses the signing identity and detects tampering and rotation across replicas", async () => {
    const signer = app.get(InstallationSigningService);
    const replica = new InstallationSigningService(new InstallationSettingsRepository(dbAdmin));
    const origin = "https://control.test";
    const original = await signer.register(origin);
    expect(await replica.discovery()).toEqual(original);
    const first = await signer.signVoiceAdminRequest("tenant", "summary", "");
    const second = await signer.signVoiceAdminRequest("tenant", "summary", "");
    expect(first?.keyId).toBe(original.keyId);
    expect(second?.keyId).toBe(original.keyId);
    expect(first?.headers["X-Voice-Proof"]).not.toBe(second?.headers["X-Voice-Proof"]);

    const singleton = eq(installationSettings.singleton, true);
    const [stored] = await dbAdmin.select().from(installationSettings).where(singleton);
    if (!stored.encryptedSigningKey) throw new Error("Missing signing key");
    const bytes = Buffer.from(stored.encryptedSigningKey, "base64");
    bytes[bytes.length - 1] ^= 1;
    await dbAdmin
      .update(installationSettings)
      .set({ encryptedSigningKey: bytes.toString("base64") })
      .where(singleton);
    await expect(signer.signVoiceSession("tenant", "user", "session")).rejects.toThrow();

    await dbAdmin.update(installationSettings).set({ encryptedSigningKey: null }).where(singleton);
    const replacement = await replica.discovery();
    expect(replacement.keyId).not.toBe(original.keyId);
    expect(await signer.signVoiceAdminRequest("tenant", "summary", "")).toMatchObject({
      origin,
      keyId: replacement.keyId,
    });
    expect(await signer.discovery()).toEqual(replacement);
  });

  it("keeps a single winner when two destinations register concurrently", async () => {
    const managing = await createApiKey({ isManaging: true });
    const results = await Promise.all(
      ["https://first.test", "https://second.test"].map((origin) =>
        register(managing.apiKey, origin),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  });
  describe("plugin connection", () => {
    const body = {
      baseUrl: "https://plugins.example.test",
      apiKey: "test-plugin-key-".repeat(4),
      webhookSecret: "test-webhook-secret-".repeat(3),
    };
    it("discovers tenants and permission, then atomically saves encrypted settings to the path tenant", async () => {
      const { apiKey, admin } = await createApiKey({ isManaging: true });
      const [{ id }] = await dbAdmin
        .insert(tenants)
        .values({ name: "Plugin tenant", host: uniqueTenantHost("plugin") })
        .returning({ id: tenants.id });
      const discovery = await request(app.getHttpServer())
        .get("/api/integration/plugins/connection")
        .set("X-API-Key", apiKey)
        .expect(200);
      expect(discovery.body.data.canConfigurePlugins).toBe(true);
      expect(discovery.body.data.tenants).toEqual(
        expect.arrayContaining([expect.objectContaining({ id })]),
      );
      const response = await request(app.getHttpServer())
        .put(`/api/integration/tenants/${id}/plugins/phishing`)
        .set("X-API-Key", apiKey)
        .set("X-Tenant-Id", admin.tenantId)
        .send(body)
        .expect(200);
      expect(response.body).toEqual({ data: { tenantId: id } });
      const stored = await dbAdmin.select().from(secrets).where(eq(secrets.tenantId, id));
      expect(stored.map((row) => row.secretName).sort()).toEqual([
        "PHISHING_API_KEY",
        "PHISHING_BASE_URL",
        "PHISHING_WEBHOOK_SECRET",
      ]);
      expect(JSON.stringify(stored)).not.toContain(body.apiKey);
      const env = app.get(EnvService),
        runner = app.get(TenantDbRunnerService);
      await expect(runner.runWithTenant(id, () => env.getEnv("PHISHING_API_KEY"))).resolves.toEqual(
        { name: "PHISHING_API_KEY", value: body.apiKey },
      );
      const ownerSecrets = await dbAdmin
        .select()
        .from(secrets)
        .where(eq(secrets.tenantId, admin.tenantId));
      expect(ownerSecrets.some((row) => row.secretName.startsWith("PHISHING_"))).toBe(false);
    });
    it("checks Mentingo-to-plugin authentication and validates a signed callback without enrollment", async () => {
      const { apiKey, admin } = await createApiKey({ isManaging: true });
      const [{ id }] = await dbAdmin
        .insert(tenants)
        .values({ name: "Verified plugin tenant", host: uniqueTenantHost("plugin-verify") })
        .returning({ id: tenants.id });
      const seen: { key?: string; tenant?: string }[] = [];
      const plugin = createServer((req, res) => {
        seen.push({ key: req.headers.authorization, tenant: String(req.headers["x-tenant-id"]) });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ capabilities: { phishingSimulation: { enabled: true } } }));
      });
      await new Promise<void>((resolve) => plugin.listen(0, "127.0.0.1", resolve));
      try {
        const address = plugin.address();
        if (!address || typeof address === "string") throw new Error("Test server has no address");
        await request(app.getHttpServer())
          .put(`/api/integration/tenants/${id}/plugins/phishing`)
          .set("X-API-Key", apiKey)
          .send({ ...body, baseUrl: `http://127.0.0.1:${address.port}` })
          .expect(200);
        const status = await request(app.getHttpServer())
          .get(`/api/integration/tenants/${id}/plugins/phishing`)
          .set("X-API-Key", apiKey)
          .set("X-Tenant-Id", admin.tenantId)
          .expect(200);
        expect(status.body.data).toEqual({ tenantId: id, reachable: true, enabled: true });
        expect(seen).toEqual([{ key: `Bearer ${body.apiKey}`, tenant: id }]);
        const nonce = "a".repeat(32),
          timestamp = String(Math.floor(Date.now() / 1000));
        const payload = JSON.stringify({ tenantId: id, nonce });
        const signature = createHmac("sha256", body.webhookSecret)
          .update(timestamp + ".")
          .update(payload)
          .digest("hex");
        const probe = await request(app.getHttpServer())
          .post("/api/phishing/webhook/probe")
          .set("Content-Type", "application/json")
          .set("X-Phishing-Timestamp", timestamp)
          .set("X-Phishing-Signature", signature)
          .send(payload)
          .expect(201);
        expect(probe.body.data).toEqual({ nonce });
        await request(app.getHttpServer())
          .post("/api/phishing/webhook/probe")
          .set("Content-Type", "application/json")
          .set("X-Phishing-Timestamp", timestamp)
          .set("X-Phishing-Signature", "0".repeat(64))
          .send(payload)
          .expect(401);
        expect(seen).toHaveLength(1);
      } finally {
        await new Promise<void>((resolve, reject) =>
          plugin.close((error) => (error ? reject(error) : resolve())),
        );
      }
    });

    it("rolls back all three settings if publishing the configuration event fails", async () => {
      const { apiKey } = await createApiKey({ isManaging: true });
      const [{ id }] = await dbAdmin
        .insert(tenants)
        .values({ name: "Rollback plugin tenant", host: uniqueTenantHost("plugin-rollback") })
        .returning({ id: tenants.id });
      const publisher = app.get(OutboxPublisher);
      const failure = jest
        .spyOn(publisher, "publish")
        .mockRejectedValueOnce(new Error("test-only outbox failure"));
      try {
        await request(app.getHttpServer())
          .put(`/api/integration/tenants/${id}/plugins/phishing`)
          .set("X-API-Key", apiKey)
          .send(body)
          .expect(500);
        expect(await dbAdmin.select().from(secrets).where(eq(secrets.tenantId, id))).toHaveLength(
          0,
        );
      } finally {
        failure.mockRestore();
      }
    });
    it("refuses a non-managing key on a multi-tenant installation", async () => {
      await dbAdmin
        .insert(tenants)
        .values({ name: "Other tenant", host: uniqueTenantHost("other") });
      const { apiKey, admin } = await createApiKey({ isManaging: false });
      const discovery = await request(app.getHttpServer())
        .get("/api/integration/plugins/connection")
        .set("X-API-Key", apiKey)
        .expect(200);
      expect(discovery.body.data.canConfigurePlugins).toBe(false);
      expect(discovery.body.data.tenants.map((tenant: { id: string }) => tenant.id)).toEqual([
        admin.tenantId,
      ]);
      await request(app.getHttpServer())
        .put(`/api/integration/tenants/${admin.tenantId}/plugins/phishing`)
        .set("X-API-Key", apiKey)
        .send(body)
        .expect(404);
    });
  });
});
