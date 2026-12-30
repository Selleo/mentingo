import {
  COURSE_LEARNING_STATE_KINDS,
  type CourseLearningStateCloseReason,
  type CourseLearningStateKind,
} from "@repo/shared";
import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { id, tenantId, timestamps, timestampWithTimezone, withTenantIdIndex } from "./utils";

import { courses, courseVersions, users } from ".";

export const courseLearningStates = pgTable(
  "course_learning_states",
  {
    ...id,
    ...timestamps,
    tenantId,
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    courseVersionId: uuid("course_version_id")
      .notNull()
      .references(() => courseVersions.id),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind")
      .$type<CourseLearningStateKind>()
      .notNull()
      .default(COURSE_LEARNING_STATE_KINDS.CURRENT),
    previousStateId: uuid("previous_state_id"),
    completedAt: timestampWithTimezone({ name: "completed_at" }),
    finishedChapterCount: integer("finished_chapter_count").notNull().default(0),
    closedAt: timestampWithTimezone({ name: "closed_at" }),
    closeReason: text("close_reason").$type<CourseLearningStateCloseReason>(),
  },
  withTenantIdIndex("course_learning_states", (table) => ({
    courseVersionIdx: index("course_learning_states_tenant_id_course_version_id_idx").on(
      table.tenantId,
      table.courseVersionId,
    ),
    learnerCourseOpenKind: uniqueIndex("course_learning_states_learner_course_open_kind_idx")
      .on(table.studentId, table.courseId, table.kind)
      .where(sql`${table.kind} <> '${sql.raw(COURSE_LEARNING_STATE_KINDS.CLOSED)}'`),
    kindCheck: check(
      "course_learning_states_kind_check",
      sql`${table.kind} IN ('${sql.raw(COURSE_LEARNING_STATE_KINDS.CURRENT)}', '${sql.raw(COURSE_LEARNING_STATE_KINDS.REPETITION)}', '${sql.raw(COURSE_LEARNING_STATE_KINDS.CLOSED)}')`,
    ),
    closedCheck: check(
      "course_learning_states_closed_check",
      sql`(${table.kind} = '${sql.raw(COURSE_LEARNING_STATE_KINDS.CLOSED)}') = (${table.closedAt} IS NOT NULL AND ${table.closeReason} IS NOT NULL)`,
    ),
  })),
);
