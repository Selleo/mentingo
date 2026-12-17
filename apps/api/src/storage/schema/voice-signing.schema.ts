import { pgTable, text } from "drizzle-orm/pg-core";

// Installation-wide. No tenant API or environment setting exposes this material.
export const voiceSigningKeys = pgTable("voice_signing_keys", {
  slot: text("slot").primaryKey(),
  encryptedPrivateKey: text("encrypted_private_key").notNull(),
});

// Separate from the key so rotation never releases the trusted destination.
export const voiceControlOrigins = pgTable("voice_control_origins", {
  slot: text("slot").primaryKey(),
  origin: text("origin").notNull(),
});
