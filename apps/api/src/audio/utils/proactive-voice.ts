import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

import type { Static } from "@sinclair/typebox";

const cutSchema = Type.Object(
  {
    action: Type.Union([Type.Literal("redirect"), Type.Literal("move")]),
    scope: Type.Union([Type.Literal("month"), Type.Literal("seats")]),
    sessionRunId: Type.String({ minLength: 1, maxLength: 256 }),
    learnerTurnId: Type.String({ minLength: 1, maxLength: 256 }),
    revision: Type.Integer({ minimum: 1 }),
    boundarySeq: Type.Integer({ minimum: 1 }),
  },
  { additionalProperties: false },
);

/** Validate the server-only Luma extension before creating any prompt instruction. */
export function parseProactiveCut(value: unknown): Static<typeof cutSchema> | null {
  return Value.Check(cutSchema, value) ? value : null;
}

/** Keep experimental role data on the loopback transport only. */
export function isProactiveVoiceLocal(baseURL: string) {
  if (process.env.MENTINGO_PROACTIVE_VOICE !== "true" || process.env.NODE_ENV === "production") {
    return false;
  }
  try {
    const url = new URL(baseURL);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
