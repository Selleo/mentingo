import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { voiceControlOrigins } from "../storage/schema/voice-signing.schema";

import { toPluginOrigin } from "./utils/integration-plugin-origin.utils";
import { VOICE_INSTALLATION_SLOT } from "./voice-installation.constants";

// Operator-only maintenance command. Never expose replacement through the integration API.
async function replaceOrigin() {
  const [expected, destination, extra] = process.argv.slice(2);
  const connection = process.env.MIGRATOR_DATABASE_URL || process.env.DATABASE_URL;
  if (!connection || !expected || !destination || extra !== undefined)
    throw new Error("Provide the Core admin database, current origin and replacement origin");
  const origin = await toPluginOrigin(destination);
  if (origin === expected) throw new Error("The new origin must differ from the current origin");

  const client = postgres(connection, { max: 1 });
  try {
    const changed = await drizzle(client)
      .update(voiceControlOrigins)
      .set({ origin })
      .where(
        and(
          eq(voiceControlOrigins.slot, VOICE_INSTALLATION_SLOT),
          eq(voiceControlOrigins.origin, expected),
        ),
      )
      .returning({ origin: voiceControlOrigins.origin });
    if (!changed.length)
      throw new Error("No matching installation origin. Verify the current origin.");
    process.stdout.write(`Updated Voice Mission Control origin from ${expected} to ${origin}\n`);
  } finally {
    await client.end();
  }
}

void replaceOrigin().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Origin update failed");
  process.exitCode = 1;
});
