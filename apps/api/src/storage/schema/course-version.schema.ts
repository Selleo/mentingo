import { COURSE_VERSION_STATUSES, type CourseVersionStatus } from "@repo/shared";
import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { id, tenantId, timestamps, timestampWithTimezone, withTenantIdIndex } from "./utils";

import { courses, users } from ".";

export const courseVersions = pgTable(
  "course_versions",
  {
    ...id,
    ...timestamps,
    tenantId,
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    status: text("status").$type<CourseVersionStatus>().notNull(),
    major: integer("major"),
    minor: integer("minor"),
    notes: text("notes"),
    publishedById: uuid("published_by_id").references(() => users.id, { onDelete: "set null" }),
    publishedAt: timestampWithTimezone({ name: "published_at" }),
  },
  withTenantIdIndex("course_versions", (table) => ({
    courseIdx: index("course_versions_tenant_id_course_id_idx").on(table.tenantId, table.courseId),
    singleDraftPerCourseIdx: uniqueIndex("course_versions_single_draft_per_course_idx")
      .on(table.courseId)
      .where(sql`${table.status} = '${sql.raw(COURSE_VERSION_STATUSES.DRAFT)}'`),
    publishedMajorPerCourseIdx: uniqueIndex("course_versions_published_major_per_course_idx")
      .on(table.courseId, table.major)
      .where(sql`${table.status} = '${sql.raw(COURSE_VERSION_STATUSES.PUBLISHED)}'`),
    numberingCheck: check(
      "course_versions_numbering_check",
      sql`(${table.status} = '${sql.raw(COURSE_VERSION_STATUSES.DRAFT)}' AND ${table.major} IS NULL AND ${table.minor} IS NULL AND ${table.publishedAt} IS NULL)
        OR (${table.status} = '${sql.raw(COURSE_VERSION_STATUSES.PUBLISHED)}' AND ${table.major} >= 1 AND ${table.minor} >= 0 AND ${table.publishedAt} IS NOT NULL)`,
    ),
  })),
);
