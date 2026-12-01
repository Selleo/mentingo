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
