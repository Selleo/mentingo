import type { EnvService } from "./services/env.service";

// Resolve within the current tenant context. Never cache or serialize a tenant key.
export async function resolveOpenAIKey(env: Pick<EnvService, "getEnv">) {
  const secret = await env.getEnv("OPENAI_API_KEY").catch(() => undefined);
  return secret?.value?.trim() || process.env.OPENAI_API_KEY?.trim() || undefined;
}
