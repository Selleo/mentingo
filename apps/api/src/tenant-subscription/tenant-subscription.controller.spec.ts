import { createHash, createPublicKey, verify } from "node:crypto";

import { Test } from "@nestjs/testing";
import { PERMISSIONS } from "@repo/shared";
import request from "supertest";

import { InstallationSigningService } from "src/integration/installation-signing.service";
import { InstallationSettingsRepository } from "src/storage/db/installation-settings.repository";
import { UserLimitRepository } from "src/user/repositories/user-limit.repository";

import { subscriptionBillingFactory } from "../../test/factory/tenant-subscription.factory";
import { startFakeMissionControl } from "../../test/helpers/fake-mission-control";

import { SubscriptionBillingClient } from "./subscription-billing.client";
import { TenantSubscriptionController } from "./tenant-subscription.controller";
import {
  ALL_REQUESTS,
  CUSTOMER_DECISIONS,
  INVALID_CHANGES,
  ORDER_OUTCOME,
  PAYMENT_REQUESTS,
  PRICE_REQUESTS,
  REFUSALS,
  SUBSCRIPTION_REQUESTS,
} from "./tenant-subscription.controller.scenarios";
import { TenantSubscriptionService } from "./tenant-subscription.service";

import type {
  FakeMissionControl,
  MissionControlRequest,
} from "../../test/helpers/fake-mission-control";
import type { INestApplication } from "@nestjs/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

const ACTIVE_USERS_COUNT = 45;
const ADMIN: CurrentUserType = {
  tenantId: "00000000-0000-4000-8000-000000000001",
  userId: "00000000-0000-4000-8000-000000000002",
  email: "admin@example.test",
  roleSlugs: [],
  permissions: [PERMISSIONS.SUBSCRIPTION_MANAGE],
};
const CUSTOMER = { userId: ADMIN.userId, email: ADMIN.email };

/** The whole request path runs, against a local stand-in for Mission Control; only the database is replaced. */
describe("TenantSubscriptionController", () => {
  let app: INestApplication;
  let missionControl: FakeMissionControl;
  let signingService: InstallationSigningService;
  let currentUser: CurrentUserType | undefined;
  let registeredOrigin: string | null;
  let encryptedPrivateKey: string | null = null;

  beforeAll(async () => {
    missionControl = await startFakeMissionControl();

    const module = await Test.createTestingModule({
      controllers: [TenantSubscriptionController],
      providers: [
        TenantSubscriptionService,
        SubscriptionBillingClient,
        InstallationSigningService,
        {
          provide: InstallationSettingsRepository,
          useValue: {
            getSettings: async () => ({ origin: registeredOrigin, encryptedPrivateKey }),
            initializeSigningKeyIfMissing: async (key: string) => (encryptedPrivateKey ??= key),
          },
        },
        {
          provide: UserLimitRepository,
          useValue: { countActiveUsers: async () => ACTIVE_USERS_COUNT },
        },
      ],
    }).compile();

    module.useLogger(false);
    signingService = module.get(InstallationSigningService);
    app = module.createNestApplication();
    app.use((incoming: { user?: CurrentUserType }, _response: unknown, next: () => void) => {
      incoming.user = currentUser;
      next();
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await missionControl.close();
  });

  beforeEach(() => {
    missionControl.received = [];
    currentUser = ADMIN;
    registeredOrigin = missionControl.origin;
    missionControl.answer = { status: 200, body: subscriptionBillingFactory.build() };
  });

  const send = ({
    method = "post",
    route,
    body,
  }: {
    method?: "get" | "post" | "put";
    route: string;
    body?: object;
  }) => request(app.getHttpServer())[method](`/tenant-subscription/${route}`).send(body);

  const hasValidProof = async (
    { method, path, headers, body }: MissionControlRequest,
    action: string,
  ) => {
    const { publicKey } = await signingService.discovery();
    const [version, keyId, nonce, signature] = String(headers["x-installation-proof"]).split(".");
    const signedData = JSON.stringify([
      `billing-${action}:v1`,
      missionControl.origin,
      keyId,
      ADMIN.tenantId,
      method,
      path,
      createHash("sha256").update(body).digest("hex"),
      Number(headers["x-installation-timestamp"]),
      nonce,
    ]);

    return (
      version === "v1" &&
      verify(
        null,
        Buffer.from(signedData),
        createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: publicKey }, format: "jwk" }),
        Buffer.from(signature, "base64url"),
      )
    );
  };

  it("shows the subscription together with the number of active users", async () => {
    const response = await send({ method: "get", route: "" }).expect(200);

    expect(response.body.data).toEqual({
      ...subscriptionBillingFactory.build(),
      activeUsersCount: ACTIVE_USERS_COUNT,
    });
    expect(missionControl.received).toMatchObject([
      { method: "GET", path: `/billing/v1/core/${ADMIN.tenantId}/overview`, body: "" },
    ]);
    expect(await hasValidProof(missionControl.received[0], "overview")).toBe(true);
  });

  it.each([
    { description: "it is billed by hand", status: 200, body: null },
    { description: "Mission Control has no billing", status: 404, body: "Not found" },
  ])("shows no subscription when $description", async ({ status, body }) => {
    missionControl.answer = { status, body };
    const response = await send({ method: "get", route: "" }).expect(200);

    expect(response.body.data).toBeNull();
  });

  it("shows no subscription and calls nobody without a registered Mission Control", async () => {
    registeredOrigin = null;
    const response = await send({ method: "get", route: "" }).expect(200);

    expect(response.body.data).toBeNull();
    expect(missionControl.received).toEqual([]);
  });

  it.each(PRICE_REQUESTS)(
    "asks for the price: $route",
    async ({ route, action, body, ...quoted }) => {
      missionControl.answer = { status: 200, body: quoted.answer };
      const response = await send({ route, body }).expect(200);

      expect(response.body.data).toEqual(quoted.answer);
      expect(JSON.parse(missionControl.received[0].body)).toEqual(body);
      expect(await hasValidProof(missionControl.received[0], action)).toBe(true);
    },
  );

  it.each(PAYMENT_REQUESTS)(
    "returns the payment page: $route",
    async ({ route, action, body, sent, namesCustomer, ...paid }) => {
      missionControl.answer = { status: 200, body: paid.answer };
      const response = await send({ route, body }).expect(200);

      expect(response.body.data).toEqual(paid.answer);
      expect(missionControl.received).toHaveLength(1);
      expect(missionControl.received[0].path).toBe(`/billing/v1/core/${ADMIN.tenantId}/${action}`);
      expect(JSON.parse(missionControl.received[0].body)).toEqual({
        ...sent,
        ...(namesCustomer && { customer: CUSTOMER }),
      });
      expect(await hasValidProof(missionControl.received[0], action)).toBe(true);
    },
  );

  it.each(SUBSCRIPTION_REQUESTS)(
    "names the person who asked and returns the new state: $route",
    async ({ method, route, action, body, sent }) => {
      const response = await send({ method, route, body }).expect(200);

      expect(response.body.data).toMatchObject({ activeUsersCount: ACTIVE_USERS_COUNT });
      expect(JSON.parse(missionControl.received[0].body)).toEqual({ ...sent, customer: CUSTOMER });
      expect(await hasValidProof(missionControl.received[0], action)).toBe(true);
    },
  );

  it("tells what became of an order", async () => {
    missionControl.answer = { status: 200, body: ORDER_OUTCOME };
    const response = await send({ method: "get", route: `orders/${ORDER_OUTCOME.id}` }).expect(200);

    expect(response.body.data).toEqual(ORDER_OUTCOME);
    expect(JSON.parse(missionControl.received[0].body)).toEqual({ orderId: ORDER_OUTCOME.id });
    expect(await hasValidProof(missionControl.received[0], "order")).toBe(true);
  });

  it("records a change without a payment page when nothing has to be paid now", async () => {
    missionControl.answer = { status: 200, body: { orderId: null, checkoutUrl: null } };
    const { body } = PAYMENT_REQUESTS[1];
    const response = await send({ route: "change", body }).expect(200);

    expect(response.body.data).toEqual({ orderId: null, checkoutUrl: null });
  });

  it.each(ALL_REQUESTS)(
    "refuses $method '$route' without the subscription permission",
    async (refusedRequest) => {
      currentUser = { ...ADMIN, permissions: [PERMISSIONS.SETTINGS_MANAGE] };
      await send(refusedRequest).expect(403);

      expect(missionControl.received).toEqual([]);
    },
  );

  it.each(CUSTOMER_DECISIONS)("refuses '$route' in support mode", async (decision) => {
    currentUser = { ...ADMIN, isSupportMode: true };
    const response = await send(decision).expect(403);

    expect(response.body.message).toBe("tenantSubscription.errors.supportModeBlocked");
    expect(missionControl.received).toEqual([]);
  });

  it("lets support staff look at the subscription", async () => {
    currentUser = { ...ADMIN, isSupportMode: true };
    await send({ method: "get", route: "" }).expect(200);
  });

  it.each(REFUSALS)("explains $description", async ({ expected, ...refusal }) => {
    missionControl.answer = refusal.answer;
    const { body } = PAYMENT_REQUESTS[0];
    const response = await send({ route: "checkout", body }).expect(expected.status);

    expect(response.body.message).toBe(expected.message);
    expect(JSON.stringify(response.body)).not.toContain("secret detail");
    expect(missionControl.received).toHaveLength(1);
  });

  it.each(INVALID_CHANGES)("does not send a change with $description", async ({ body }) => {
    await send({ route: "change", body }).expect(400);

    expect(missionControl.received).toEqual([]);
  });
});
