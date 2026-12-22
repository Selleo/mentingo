import { integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { id, tenantId, timestamps, withTenantIdIndex } from "./utils";

import { courses } from "./index";

import type { SupportedLanguages } from "@repo/shared";

export const courseTranslationRuns = pgTable(
  "course_translation_runs",
  {
    ...id,
    tenantId,
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    language: text("language").$type<SupportedLanguages>().notNull(),
    actorId: uuid("actor_id").notNull(),
    dispatchId: uuid("dispatch_id").notNull(),
    epoch: integer("epoch").notNull().default(0),
    status: text("status").$type<"queued" | "running" | "completed" | "failed">().notNull(),
    completedFields: integer("completed_fields").notNull().default(0),
    totalFields: integer("total_fields").notNull().default(0),
    checkpoints: jsonb("checkpoints").$type<Record<string, string>>().notNull().default({}),
    ...timestamps,
  },
  withTenantIdIndex("course_translation_runs", (table) => ({
    courseLanguageIdx: uniqueIndex("course_translation_runs_course_language_idx").on(
      table.tenantId,
      table.courseId,
      table.language,
    ),
  })),
);
