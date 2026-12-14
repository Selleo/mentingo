import { ServiceUnavailableException } from "@nestjs/common";
import { Value } from "@sinclair/typebox/value";

import { voiceUsageSchema, type VoiceUsage } from "./schemas/voice-usage.schema";

const summaries = new Map<string, VoiceUsage>();
export async function voiceRequest(tenantId: string, action: "capacity" | "summary") {
  const origin = process.env.VOICE_MC_ORIGIN;
  const secret = process.env.VOICE_CORE_SECRET;
  if (!origin || !secret) return null;
  const url = new URL("/voice/v1/core/" + encodeURIComponent(tenantId) + "/" + action, origin);
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname))
    throw new Error("Untrusted voice endpoint");
  const response = await fetch(url.href, {
    headers: { Authorization: "Bearer " + secret },
    method: action === "capacity" ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) throw new ServiceUnavailableException();
  return response.json() as Promise<unknown>;
}
export async function readVoiceUsage(tenantId: string) {
  if (!process.env.VOICE_MC_ORIGIN || !process.env.VOICE_CORE_SECRET) return null;
  const previous = summaries.get(tenantId);
  if (previous && Date.now() - previous.asOf < 60000) return previous;
  try {
    const result = await voiceRequest(tenantId, "summary");
    if (result === null) {
      summaries.delete(tenantId);
      return null;
    }
    if (!Value.Check(voiceUsageSchema, result)) throw new ServiceUnavailableException();
    summaries.set(tenantId, result);
    return result;
  } catch {
    if (previous) return previous;
    throw new ServiceUnavailableException();
  }
}
