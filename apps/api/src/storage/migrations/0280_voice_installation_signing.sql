CREATE TABLE IF NOT EXISTS "voice_signing_keys" (
	"slot" text PRIMARY KEY NOT NULL,
	"encrypted_private_key" text NOT NULL
);
