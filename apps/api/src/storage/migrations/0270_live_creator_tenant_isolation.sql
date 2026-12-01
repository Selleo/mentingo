ALTER TABLE "live_creator_sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "live_creator_sessions_tenant_isolation" ON "live_creator_sessions"
USING ("tenant_id" = current_setting('app.tenant_id', true)::uuid)
WITH CHECK ("tenant_id" = current_setting('app.tenant_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "live_creator_receipts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "live_creator_receipts_tenant_isolation" ON "live_creator_receipts"
USING ("tenant_id" = current_setting('app.tenant_id', true)::uuid)
WITH CHECK ("tenant_id" = current_setting('app.tenant_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "ai_person_reference_scopes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "ai_person_reference_scopes_tenant_isolation" ON "ai_person_reference_scopes"
USING ("tenant_id" = current_setting('app.tenant_id', true)::uuid)
WITH CHECK ("tenant_id" = current_setting('app.tenant_id', true)::uuid);
