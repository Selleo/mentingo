CREATE TABLE IF NOT EXISTS "course_authoring_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL,
	"origin_hash" text NOT NULL,
	"group_hash" text NOT NULL,
	"binding_id" uuid NOT NULL,
	"owner_id" uuid,
	"lease_until" timestamp(3) with time zone,
	"healthy_until" timestamp(3) with time zone
);
--> statement-breakpoint
ALTER TABLE "course_authoring_context_bindings" ADD COLUMN "delivery_binding_id" uuid;--> statement-breakpoint
ALTER TABLE "course_authoring_drafts" ADD COLUMN "delivery_binding_id" uuid;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_authoring_subscriptions" ADD CONSTRAINT "course_authoring_subscriptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "course_authoring_subscriptions_tenant_id_idx" ON "course_authoring_subscriptions" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "course_authoring_subscriptions_origin_unique" ON "course_authoring_subscriptions" USING btree ("tenant_id","origin_hash");