ALTER TABLE "course_authoring_context_bindings" ADD COLUMN "poll_failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "course_authoring_context_bindings" ADD COLUMN "next_poll_at" timestamp(3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "course_authoring_drafts" ADD COLUMN "poll_failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "course_authoring_drafts" ADD COLUMN "next_poll_at" timestamp(3) with time zone DEFAULT now() NOT NULL;