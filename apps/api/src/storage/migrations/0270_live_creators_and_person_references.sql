CREATE TABLE IF NOT EXISTS "ai_person_reference_scopes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"surface" text NOT NULL,
	"scope_id" uuid NOT NULL,
	"destination" uuid,
	"bindings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "live_creator_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"request_hash" text NOT NULL,
	"target_id" uuid,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "live_creator_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"language" text NOT NULL,
	"command_id" uuid NOT NULL,
	"target_id" uuid,
	"baseline" jsonb NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "creator_action" jsonb;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ai_person_reference_scopes" ADD CONSTRAINT "ai_person_reference_scopes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ai_person_reference_scopes" ADD CONSTRAINT "ai_person_reference_scopes_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "live_creator_receipts" ADD CONSTRAINT "live_creator_receipts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "live_creator_receipts" ADD CONSTRAINT "live_creator_receipts_session_id_live_creator_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."live_creator_sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "live_creator_sessions" ADD CONSTRAINT "live_creator_sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "live_creator_sessions" ADD CONSTRAINT "live_creator_sessions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_person_reference_scopes_tenant_id_idx" ON "ai_person_reference_scopes" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ai_person_ref_owned_scope_unique" ON "ai_person_reference_scopes" USING btree ("tenant_id","owner_id","surface","scope_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "live_creator_receipts_tenant_id_idx" ON "live_creator_receipts" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "live_creator_sessions_tenant_id_idx" ON "live_creator_sessions" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "live_creator_session_command_unique" ON "live_creator_sessions" USING btree ("tenant_id","owner_id","command_id");