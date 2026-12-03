ALTER TABLE "mcp_tool_usage_days" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "mcp_tool_usage_days_tenant_isolation" ON "mcp_tool_usage_days"
USING ("tenant_id" = current_setting('app.tenant_id', true)::uuid)
WITH CHECK ("tenant_id" = current_setting('app.tenant_id', true)::uuid);
