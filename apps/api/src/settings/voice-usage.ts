import { ConflictException, ServiceUnavailableException } from "@nestjs/common";
import { Value } from "@sinclair/typebox/value";
import axios from "axios";

import { isAllowedPluginOrigin } from "src/integration/utils/integration-plugin-origin.utils";

import {
  voiceUsageSchema,
  type VoiceUsage,
  type VoiceTimeRequest,
} from "./schemas/voice-usage.schema";

import type { InstallationSigningService } from "src/integration/installation-signing.service";
import type { RedisClient } from "src/redis/redis.types";
class VoiceAuthorizationError extends ServiceUnavailableException {}

export async function voiceRequest(
  signer: InstallationSigningService,
  tenantId: string,
  action: "capacity" | "summary" | "requests",
  request?: VoiceTimeRequest & { email: string },
) {
  const body = request ? JSON.stringify(request) : undefined;
  const signed = await signer.signVoiceAdminRequest(tenantId, action, body ?? "");
  if (!signed) return null;
  return sendVoiceRequest(signed, action, body);
}

async function sendVoiceRequest(
  signed: NonNullable<Awaited<ReturnType<InstallationSigningService["signVoiceAdminRequest"]>>>,
  action: "capacity" | "summary" | "requests",
  body?: string,
) {
  if (!(await isAllowedPluginOrigin(signed.origin))) throw new VoiceAuthorizationError();
  const url = new URL(signed.path, signed.origin);
  const response = await axios
    .request<unknown>({
      url: url.href,
      headers: {
        ...signed.headers,
        ...(body && { "Content-Type": "application/json" }),
      },
      data: body,
      method: signed.method,
      maxRedirects: 0,
      proxy: false,
      validateStatus: () => true,
      signal: AbortSignal.timeout(3500),
    })
    .catch(() => {
      throw new ServiceUnavailableException();
    });
  if (response.status === 409 && action === "requests") throw new ConflictException();
  if (response.status === 401 || response.status === 403) throw new VoiceAuthorizationError();
  if (response.status < 200 || response.status >= 300) throw new ServiceUnavailableException();
  return response.data;
}
const billingMonth = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Warsaw",
  year: "numeric",
  month: "2-digit",
});
const prefix = (tenantId: string) => "voice:summary:" + tenantId + ":";

export async function invalidateVoiceUsage(tenantId: string, redis: RedisClient) {
  // A concurrent read may finish after this event. Version its key to fence stale writes.
  const key = prefix(tenantId) + "version";
  await redis.multi().incr(key).expire(key, 86400).exec();
}

function decode(raw: string | null): VoiceUsage | undefined {
  if (!raw) return;
  try {
    const data: unknown = JSON.parse(raw);
    if (Value.Check(voiceUsageSchema, data)) return data;
  } catch {
    return;
  }
}

export async function readVoiceUsage(
  signer: InstallationSigningService,
  tenantId: string,
  redis: RedisClient,
) {
  const signed = await signer.signVoiceAdminRequest(tenantId, "summary", "");
  if (!signed) return null;
  const base = prefix(tenantId) + signed.origin + ":" + signed.keyId + ":";
  const version = await redis.get(prefix(tenantId) + "version").catch(() => null);
  const fresh = base + billingMonth.format(new Date()) + ":" + (version ?? "0");
  const last = base + "last";
  const cached = decode(await redis.get(fresh).catch(() => null));
  if (cached) return cached;
  try {
    const result = await sendVoiceRequest(signed, "summary");
    if (result === null) {
      await redis.del(last).catch(() => undefined);
      return null;
    }
    if (!Value.Check(voiceUsageSchema, result)) throw new ServiceUnavailableException();
    const snapshot = JSON.stringify(result);
    await redis
      .multi()
      .set(fresh, snapshot, { EX: 60 })
      .set(last, snapshot, { EX: 86400 })
      .exec()
      .catch(() => undefined);
    return result;
  } catch (error) {
    if (error instanceof VoiceAuthorizationError) {
      await redis.del(last).catch(() => undefined);
      throw error;
    }
    const previous = decode(await redis.get(last).catch(() => null));
    if (previous) return previous;
    throw new ServiceUnavailableException();
  }
}
