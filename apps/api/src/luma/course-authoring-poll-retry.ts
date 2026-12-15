import { isAxiosError } from "axios";
import { sql } from "drizzle-orm";

function retryAfterMs(value: unknown) {
  if (typeof value !== "string") return 0;
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(delay) ? Math.min(86_400_000, Math.max(0, delay)) : 0;
}

/** Keep probing missing sessions because an integration change can restore access. */
export function authoringPollRetry(error: unknown, failures: number) {
  if (!isAxiosError(error)) return undefined;
  const status = error.response?.status;
  let delay = Math.min(300_000, 20_000 * 2 ** Math.min(failures, 4));
  if (status === 404) delay = [60_000, 300_000, 1_800_000][failures] ?? 3_600_000;
  if (status === 401 || status === 403) delay = 3_600_000;
  const minimum = retryAfterMs(error.response?.headers?.["retry-after"]);
  return {
    status: status ?? "transport",
    delayMs: Math.max(minimum, delay) + Math.floor(Math.random() * delay * 0.1),
  };
}

export function deferredPoll(failures: number, delayMs: number) {
  return {
    pollFailures: Math.min(32, failures + 1),
    nextPollAt: sql`clock_timestamp() + ${delayMs}::double precision * interval '1 millisecond'`,
  };
}
