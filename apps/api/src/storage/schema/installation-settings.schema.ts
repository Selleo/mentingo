import { sql } from "drizzle-orm";
import { boolean, check, pgTable, text } from "drizzle-orm/pg-core";

// Shared by all tenants. Only the installation administrator can access this row.
export const installationSettings = pgTable(
  "installation_settings",
  {
    singleton: boolean("singleton").primaryKey().default(true),
    missionControlOrigin: text("mission_control_origin"),
    encryptedVoiceSigningKey: text("encrypted_voice_signing_key"),
  },
  (table) => ({
    singletonCheck: check("installation_settings_singleton", sql`${table.singleton} IS TRUE`),
  }),
);
