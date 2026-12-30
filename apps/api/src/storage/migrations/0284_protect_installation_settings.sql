-- Drizzle Kit 0.22 omits CHECK constraints and row-level security from generated SQL.
ALTER TABLE "installation_settings" ADD CONSTRAINT "installation_settings_singleton" CHECK ("singleton" IS TRUE);
--> statement-breakpoint
ALTER TABLE "installation_settings" ENABLE ROW LEVEL SECURITY;
