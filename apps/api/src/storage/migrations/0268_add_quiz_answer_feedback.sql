ALTER TABLE "assessment_question_choice_options" ADD COLUMN "feedback" text;--> statement-breakpoint
ALTER TABLE "assessment_questions" ADD COLUMN "correct_feedback" jsonb;--> statement-breakpoint
ALTER TABLE "assessment_questions" ADD COLUMN "incorrect_feedback" jsonb;