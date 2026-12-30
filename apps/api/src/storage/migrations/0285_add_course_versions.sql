CREATE TABLE IF NOT EXISTS "course_version_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL,
	"course_version_id" uuid NOT NULL,
	"minor" integer NOT NULL,
	"published_by_id" uuid,
	"published_at" timestamp(3) with time zone NOT NULL,
	"changes" jsonb NOT NULL,
	CONSTRAINT "course_version_revisions_version_minor_unique" UNIQUE("course_version_id","minor")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "course_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"status" text NOT NULL,
	"major" integer,
	"minor" integer,
	"published_by_id" uuid,
	"published_at" timestamp(3) with time zone,
	"source_course_version_id" uuid,
	"pending_available_locales" text[]
);
--> statement-breakpoint
ALTER TABLE "course_learning_states" DROP CONSTRAINT "course_learning_states_learner_course_kind";--> statement-breakpoint
ALTER TABLE "course_learning_states" ADD COLUMN "course_version_id" uuid;--> statement-breakpoint
ALTER TABLE "course_learning_states" ADD COLUMN "closed_at" timestamp(3) with time zone;--> statement-breakpoint
ALTER TABLE "course_learning_states" ADD COLUMN "close_reason" text;--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN "course_version_number" text;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN "course_version_id" uuid;--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN "lineage_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "lineage_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_version_revisions" ADD CONSTRAINT "course_version_revisions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_version_revisions" ADD CONSTRAINT "course_version_revisions_course_version_id_course_versions_id_fk" FOREIGN KEY ("course_version_id") REFERENCES "public"."course_versions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_version_revisions" ADD CONSTRAINT "course_version_revisions_published_by_id_users_id_fk" FOREIGN KEY ("published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_published_by_id_users_id_fk" FOREIGN KEY ("published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "course_version_revisions_tenant_id_idx" ON "course_version_revisions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "course_versions_tenant_id_idx" ON "course_versions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "course_versions_tenant_id_course_id_idx" ON "course_versions" USING btree ("tenant_id","course_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "course_versions_single_draft_per_course_idx" ON "course_versions" USING btree ("course_id") WHERE "course_versions"."status" = 'draft';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "course_versions_published_major_per_course_idx" ON "course_versions" USING btree ("course_id","major") WHERE "course_versions"."status" = 'published';--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_learning_states" ADD CONSTRAINT "course_learning_states_course_version_id_course_versions_id_fk" FOREIGN KEY ("course_version_id") REFERENCES "public"."course_versions"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chapters" ADD CONSTRAINT "chapters_course_version_id_course_versions_id_fk" FOREIGN KEY ("course_version_id") REFERENCES "public"."course_versions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "course_learning_states_tenant_id_course_version_id_idx" ON "course_learning_states" USING btree ("tenant_id","course_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "course_learning_states_learner_course_open_kind_idx" ON "course_learning_states" USING btree ("student_id","course_id","kind") WHERE "course_learning_states"."kind" <> 'closed';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chapters_tenant_id_course_version_id_idx" ON "chapters" USING btree ("tenant_id","course_version_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chapters_tenant_id_lineage_id_idx" ON "chapters" USING btree ("tenant_id","lineage_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lessons_tenant_id_lineage_id_idx" ON "lessons" USING btree ("tenant_id","lineage_id");