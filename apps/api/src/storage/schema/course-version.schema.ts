import {
  COURSE_VERSION_STATUSES,
  type CourseVersionStatus,
  type SupportedLanguages,
} from "@repo/shared";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { id, tenantId, timestamps, timestampWithTimezone, withTenantIdIndex } from "./utils";

import { courses, users } from ".";

import type { CourseVersionWordingChange } from "src/course-versions/comparison/course-version-comparison.types";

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
    publishedById: uuid("published_by_id").references(() => users.id, { onDelete: "set null" }),
    publishedAt: timestampWithTimezone({ name: "published_at" }),
    sourceCourseVersionId: uuid("source_course_version_id"),
    /**
     * A draft's languages when it adds or removes one; null keeps the course's languages.
     * Publishing the draft makes them the course's languages.
     */
    pendingAvailableLocales: text("pending_available_locales")
      .array()
      .$type<SupportedLanguages[]>(),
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

/** A wording publish of a version (x.y to x.y+1) and the text it replaced. */
export const courseVersionRevisions = pgTable(
  "course_version_revisions",
  {
    ...id,
    ...timestamps,
    tenantId,
    courseVersionId: uuid("course_version_id")
      .notNull()
      .references(() => courseVersions.id, { onDelete: "cascade" }),
    minor: integer("minor").notNull(),
    publishedById: uuid("published_by_id").references(() => users.id, { onDelete: "set null" }),
    publishedAt: timestampWithTimezone({ name: "published_at" }).notNull(),
    changes: jsonb("changes").$type<CourseVersionWordingChange[]>().notNull(),
  },
  withTenantIdIndex("course_version_revisions", (table) => ({
    versionMinorUnique: unique("course_version_revisions_version_minor_unique").on(
      table.courseVersionId,
      table.minor,
    ),
  })),
);
