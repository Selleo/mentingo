import { pgTable, text } from "drizzle-orm/pg-core";

// Installation-wide. No tenant API or environment setting exposes this material.
export const voiceSigningKeys = pgTable("voice_signing_keys", {
  slot: text("slot").primaryKey(),
  encryptedPrivateKey: text("encrypted_private_key").notNull(),
});
