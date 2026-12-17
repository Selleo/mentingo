import { ConflictException, ServiceUnavailableException } from "@nestjs/common";
import { Value } from "@sinclair/typebox/value";

import {
  voiceUsageSchema,
  type VoiceUsage,
  type VoiceTimeRequest,
} from "./schemas/voice-usage.schema";

import type { VoiceSigningService } from "src/integration/voice-signing.service";
import type { RedisClient } from "src/redis/redis.types";
class VoiceAuthorizationError extends ServiceUnavailableException {}

export async function voiceRequest(
  signer: VoiceSigningService,
  tenantId: string,
  action: "capacity" | "summary" | "requests",
  request?: VoiceTimeRequest & { email: string },
) {
  const origin = process.env.VOICE_MC_ORIGIN;
  if (!origin) return null;
  const body = request ? JSON.stringify(request) : undefined;
  const signed = await signer.admin(tenantId, action, body ?? "");
  const url = new URL(signed.path, origin);
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname))
    throw new Error("Untrusted voice endpoint");
  const response = await fetch(url.href, {
    headers: {
      ...signed.headers,
      ...(request && { "Content-Type": "application/json" }),
    },
    body,
    method: signed.method,
    redirect: "error",
    signal: AbortSignal.timeout(3500),
  }).catch(() => {
    throw new ServiceUnavailableException();
  });
  if (response.status === 409 && action === "requests") throw new ConflictException();
  if (response.status === 401 || response.status === 403) throw new VoiceAuthorizationError();
  if (!response.ok) throw new ServiceUnavailableException();
  return response.json() as Promise<unknown>;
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
  signer: VoiceSigningService,
  tenantId: string,
  redis: RedisClient,
) {
  if (!process.env.VOICE_MC_ORIGIN) return null;
  const base =
    prefix(tenantId) +
    new URL(process.env.VOICE_MC_ORIGIN).origin +
    ":" +
    (await signer.discovery()).keyId +
    ":";
  const version = await redis.get(prefix(tenantId) + "version").catch(() => null);
  const fresh = base + billingMonth.format(new Date()) + ":" + (version ?? "0");
  const last = base + "last";
  const cached = decode(await redis.get(fresh).catch(() => null));
  if (cached) return cached;
  try {
    const result = await voiceRequest(signer, tenantId, "summary");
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
