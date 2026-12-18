-- Custom: drizzle-kit 0.22 does not generate CHECK constraints or RLS policies; the checks mirror course-version.schema.ts and course-learning-state.schema.ts.
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_numbering_check" CHECK (
  ("status" = 'draft' AND "major" IS NULL AND "minor" IS NULL AND "published_at" IS NULL)
  OR ("status" = 'published' AND "major" >= 1 AND "minor" >= 0 AND "published_at" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "course_learning_states" DROP CONSTRAINT IF EXISTS "course_learning_states_kind_check";
--> statement-breakpoint
ALTER TABLE "course_learning_states" ADD CONSTRAINT "course_learning_states_kind_check" CHECK ("kind" IN ('current', 'repetition', 'closed'));
--> statement-breakpoint
ALTER TABLE "course_learning_states" ADD CONSTRAINT "course_learning_states_closed_check" CHECK (("kind" = 'closed') = ("closed_at" IS NOT NULL AND "close_reason" IS NOT NULL));
--> statement-breakpoint
ALTER TABLE "course_versions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "course_versions_tenant_isolation" ON "course_versions"
USING ("tenant_id" = current_setting('app.tenant_id', true)::uuid)
WITH CHECK ("tenant_id" = current_setting('app.tenant_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "course_version_revisions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "course_version_revisions_tenant_isolation" ON "course_version_revisions"
USING ("tenant_id" = current_setting('app.tenant_id', true)::uuid)
WITH CHECK ("tenant_id" = current_setting('app.tenant_id', true)::uuid);
--> statement-breakpoint
-- Every existing course gets version 1.0 built from its current content. Its published_at marks
-- when versioning started for the course: runs completed before it are "before versioning".
INSERT INTO "course_versions" ("tenant_id", "course_id", "status", "major", "minor", "published_at")
SELECT "tenant_id", "id", 'published', 1, 0, CURRENT_TIMESTAMP
FROM "courses"
ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "chapters" target SET "course_version_id" = version."id"
FROM "course_versions" version
WHERE version."course_id" = target."course_id"
  AND version."status" = 'published'
  AND version."major" = 1
  AND target."course_version_id" IS NULL;
--> statement-breakpoint
UPDATE "course_learning_states" target SET "course_version_id" = version."id"
FROM "course_versions" version
WHERE version."course_id" = target."course_id"
  AND version."status" = 'published'
  AND version."major" = 1
  AND target."course_version_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "course_learning_states" ALTER COLUMN "course_version_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "chapters" ALTER COLUMN "course_version_id" SET NOT NULL;
