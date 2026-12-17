CREATE TABLE IF NOT EXISTS "calendar_subscription_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"subscription_id" uuid NOT NULL,
	"calendar_event_id" uuid NOT NULL,
	"external_event_id" text NOT NULL,
	"web_link" text,
	"title_placeholder" text,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "calendar_subscription_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"subscription_id" uuid NOT NULL,
	"group_id" uuid,
	"user_id" uuid,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "calendar_subscription_user_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"subscription_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"is_visible" boolean DEFAULT true NOT NULL,
	"color" text,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "calendar_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"name" text NOT NULL,
	"encrypted_feed_url" jsonb NOT NULL,
	"feed_host" text NOT NULL,
	"default_color" text NOT NULL,
	"is_always_visible" boolean DEFAULT false NOT NULL,
	"visibility_scope" text DEFAULT 'everyone' NOT NULL,
	"status" text DEFAULT 'syncing' NOT NULL,
	"error_code" text,
	"feed_content_hash" text,
	"last_sync_attempt_at" timestamp(3) with time zone,
	"last_successful_sync_at" timestamp(3) with time zone,
	"created_by_user_id" uuid,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_events" ADD CONSTRAINT "calendar_subscription_events_subscription_id_calendar_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."calendar_subscriptions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_events" ADD CONSTRAINT "calendar_subscription_events_calendar_event_id_calendar_events_id_fk" FOREIGN KEY ("calendar_event_id") REFERENCES "public"."calendar_events"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_events" ADD CONSTRAINT "calendar_subscription_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_targets" ADD CONSTRAINT "calendar_subscription_targets_subscription_id_calendar_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."calendar_subscriptions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_targets" ADD CONSTRAINT "calendar_subscription_targets_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_targets" ADD CONSTRAINT "calendar_subscription_targets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_targets" ADD CONSTRAINT "calendar_subscription_targets_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_user_preferences" ADD CONSTRAINT "calendar_subscription_user_preferences_subscription_id_calendar_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."calendar_subscriptions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_user_preferences" ADD CONSTRAINT "calendar_subscription_user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscription_user_preferences" ADD CONSTRAINT "calendar_subscription_user_preferences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscriptions" ADD CONSTRAINT "calendar_subscriptions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calendar_subscriptions" ADD CONSTRAINT "calendar_subscriptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "calendar_subscription_events_tenant_id_idx" ON "calendar_subscription_events" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calendar_subscription_events_calendar_event_unique_idx" ON "calendar_subscription_events" USING btree ("calendar_event_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calendar_subscription_events_subscription_event_unique_idx" ON "calendar_subscription_events" USING btree ("tenant_id","subscription_id","external_event_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "calendar_subscription_targets_tenant_id_idx" ON "calendar_subscription_targets" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calendar_subscription_targets_subscription_group_unique_idx" ON "calendar_subscription_targets" USING btree ("subscription_id","group_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calendar_subscription_targets_subscription_user_unique_idx" ON "calendar_subscription_targets" USING btree ("subscription_id","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "calendar_subscription_targets_group_idx" ON "calendar_subscription_targets" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "calendar_subscription_targets_user_idx" ON "calendar_subscription_targets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "calendar_subscription_user_preferences_tenant_id_idx" ON "calendar_subscription_user_preferences" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calendar_subscription_user_preferences_subscription_user_unique_idx" ON "calendar_subscription_user_preferences" USING btree ("tenant_id","subscription_id","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "calendar_subscriptions_tenant_id_idx" ON "calendar_subscriptions" USING btree ("tenant_id");