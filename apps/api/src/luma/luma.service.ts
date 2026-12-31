import { createHash } from "node:crypto";

import { createLumaClient, DeliveryError } from "@mentingo/luma-sdk";
import { BadRequestException, NotFoundException, Injectable } from "@nestjs/common";

import { EnvService } from "src/env/services/env.service";
import { InstallationSigningService } from "src/integration/installation-signing.service";
import { dbAls } from "src/storage/db/db-als.store";

import { CourseAuthoringDeliveryRepository } from "./course-authoring-delivery.repository";

const fingerprint = (value: string) => createHash("sha256").update(value).digest("hex");

@Injectable()
export class LumaService {
  private readonly enrolled = new WeakMap<object, { sessionId: string; bindingId: string }>();

  constructor(
    private readonly envService: EnvService,
    private readonly installationSigningService: InstallationSigningService,
    private readonly courseAuthoringDeliveryRepository: CourseAuthoringDeliveryRepository,
  ) {}

  private async configuration() {
    const apiKey = await this.envService
      .getEnv("LUMA_API_KEY")
      .then((result) => result.value)
      .catch((error: unknown) => {
        if (error instanceof NotFoundException) return process.env.LUMA_API_KEY;
        throw error;
      });
    const baseURL = process.env.LUMA_BASE_URL;
    if (!baseURL || !apiKey) {
      throw new BadRequestException("adminCourseView.toast.lumaNotConfigured");
    }
    return { apiKey, baseURL, tenantId: dbAls.getStore()?.tenantId };
  }

  async getLumaClient() {
    const config = await this.configuration();
    const client = createLumaClient({
      ...config,
      authoringDelivery: {
        signedRequests: true,
        resolve: async (create, target) => {
          if (!target) throw new Error("An SDK with signed authoring request support is required");
          const sub = await this.membership(config, create);
          return sub?.authorize("request", target);
        },
        onBound: (sessionId, bindingId) => this.enrolled.set(client, { sessionId, bindingId }),
      },
    });
    return client;
  }

  bindingFor(client: object, sessionId: string) {
    const row = this.enrolled.get(client);
    if (row?.sessionId === sessionId) return row.bindingId;
  }

  async subscriber() {
    const config = await this.configuration().catch((error: unknown) => {
      if (error instanceof BadRequestException) return;
      throw error;
    });
    if (config) return this.membership(config, false);
  }

  private async membership(
    config: Awaited<ReturnType<LumaService["configuration"]>>,
    create: boolean,
  ) {
    const { tenantId, baseURL, apiKey } = config;
    if (!tenantId) return;
    const url = new URL(baseURL);
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      return;
    const origin = url.origin + url.pathname.replace(/\/$/, "");
    const client = createLumaClient(config);
    if (!client.delivery) return;
    const originHash = fingerprint(origin);
    const group = fingerprint(JSON.stringify([origin, apiKey]));
    const apiKeyHash = fingerprint(apiKey);
    const repository = this.courseAuthoringDeliveryRepository;
    let subscription = await repository.find(tenantId, originHash);
    if (!subscription && !create) return;

    if (!subscription || subscription.groupHash !== group) {
      const proof = await this.installationSigningService.signAuthoring(
        tenantId,
        url.origin,
        apiKeyHash,
        "enroll",
        [],
      );
      // Unpaired installations keep the historical recovery path. Never downgrade a bound tenant.
      if (!proof) {
        if (subscription) throw new Error("Missing authoring installation identity");
        return;
      }
      let bindingId: string;
      try {
        bindingId = await client.delivery.enroll(proof);
      } catch (error) {
        if (
          !subscription &&
          error instanceof DeliveryError &&
          [404, 405].includes(error.status ?? 0)
        )
          return;
        throw error;
      }
      subscription = await repository.remember(tenantId, originHash, group, bindingId);
    }
    const { id, bindingId } = subscription;
    const authorize = async (
      action: "stream" | "request" | "ack",
      target: readonly string[] = [],
    ) => {
      const proof = await this.installationSigningService.signAuthoring(
        tenantId,
        url.origin,
        apiKeyHash,
        action,
        [bindingId, ...target],
      );
      if (!proof) throw new Error("Missing authoring installation identity");
      return { bindingId, proof };
    };
    return { tenantId, group, id, bindingId, authorize, delivery: client.delivery };
  }
}
