ALTER TABLE "ai_person_reference_scopes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "ai_person_reference_scopes_tenant_isolation" ON "ai_person_reference_scopes"
USING ("tenant_id" = current_setting('app.tenant_id', true)::uuid)
WITH CHECK ("tenant_id" = current_setting('app.tenant_id', true)::uuid);
