-- Custom SQL migration file, put you code below! ---- Only the privileged auth connection may manage these records. No policies
-- grant the application role access, even within the current tenant.
ALTER TABLE "mcp_oauth_records" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "mcp_grant_versions" ENABLE ROW LEVEL SECURITY;
