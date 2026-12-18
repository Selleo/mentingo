CREATE TABLE IF NOT EXISTS "installation_settings" (
	"singleton" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"mission_control_origin" text,
	"encrypted_voice_signing_key" text
);
