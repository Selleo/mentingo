ALTER TABLE "course_authoring_context_bindings" ADD COLUMN "delivery_binding_id" uuid;--> statement-breakpoint
ALTER TABLE "course_authoring_drafts" ADD COLUMN "delivery_binding_id" uuid;