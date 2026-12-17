import { createHash } from "node:crypto";

import { createLumaClient, DeliveryError } from "@mentingo/luma-sdk";
import { BadRequestException, NotFoundException, Injectable, Inject } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { EnvService } from "src/env/services/env.service";
import { dbAls } from "src/storage/db/db-als.store";
import { DB } from "src/storage/db/db.providers";
import { secrets } from "src/storage/schema";

const fingerprint = (value: string) => createHash("sha256").update(value).digest("hex");

@Injectable()
export class LumaService {
  private readonly enrolled = new WeakMap<object, { sessionId: string; bindingId: string }>();

  constructor(
    private readonly envService: EnvService,
    @Inject(DB) private readonly db: DatabasePg,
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
        resolve: async (create) => (await this.membership(config, create))?.member,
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
    const secret = await this.envService.authoringProof(fingerprint(origin), create);
    if (!secret) return;
    const group = fingerprint(JSON.stringify([origin, apiKey]));
    const meta = secret.metadata as { bindingId?: string; group?: string; retryAt?: number } | null;
    let bindingId = meta?.bindingId;
    if (!bindingId || group !== meta?.group) {
      if (!bindingId && meta?.group === group && (meta.retryAt ?? 0) > Date.now()) return;
      try {
        bindingId = await client.delivery.enroll(secret.proof);
      } catch (error) {
        if (
          bindingId ||
          !(error instanceof DeliveryError) ||
          ![404, 405].includes(error.status ?? 0)
        )
          throw error;
        await this.db
          .update(secrets)
          .set({
            metadata: sql`${JSON.stringify({ group, retryAt: Date.now() + 300000 })}::text::jsonb`,
          })
          .where(
            and(
              eq(secrets.id, secret.id),
              eq(secrets.tenantId, tenantId),
              sql`${secrets.metadata}->>'bindingId' IS NULL`,
            ),
          );
        return;
      }
      await this.db
        .update(secrets)
        .set({ metadata: sql`${JSON.stringify({ bindingId, group })}::text::jsonb` })
        .where(and(eq(secrets.id, secret.id), eq(secrets.tenantId, tenantId)));
    }
    return {
      tenantId,
      group,
      id: secret.id,
      member: { bindingId, proof: secret.proof },
      delivery: client.delivery,
    };
  }
}
