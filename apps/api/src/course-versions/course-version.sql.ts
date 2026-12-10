import { COURSE_VERSION_STATUSES } from "@repo/shared";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { alias, QueryBuilder } from "drizzle-orm/pg-core";
import { match } from "ts-pattern";

import { courseLearningContext } from "src/course-repetition/course-learning-context";
import { chapters, courseLearningStates, courseVersions } from "src/storage/schema";

import { COURSE_VERSION_AUDIENCES } from "./course-version.constants";

import type { CourseVersionViewer } from "./course-version.types";
import type { SQL, SQLWrapper } from "drizzle-orm";
import type { UUIDType } from "src/common";

const queryBuilder = new QueryBuilder();
const resolvedVersion = alias(courseVersions, "resolved_course_version");
const learnerRun = alias(courseLearningStates, "learner_course_run");

type CourseIdReference = UUIDType | SQLWrapper;

const currentPublishedCourseVersionId = (courseId: CourseIdReference) =>
  sql<UUIDType>`(${queryBuilder
    .select({ id: resolvedVersion.id })
    .from(resolvedVersion)
    .where(
      and(
        eq(resolvedVersion.courseId, courseId),
        eq(resolvedVersion.status, COURSE_VERSION_STATUSES.PUBLISHED),
      ),
    )
    .orderBy(desc(resolvedVersion.major))
    .limit(1)})`;

const draftCourseVersionId = (courseId: CourseIdReference) =>
  sql<UUIDType>`(${queryBuilder
    .select({ id: resolvedVersion.id })
    .from(resolvedVersion)
    .where(
      and(
        eq(resolvedVersion.courseId, courseId),
        eq(resolvedVersion.status, COURSE_VERSION_STATUSES.DRAFT),
      ),
    )})`;

const pinnedRunCourseVersionId = (courseId: CourseIdReference, learningStateId: UUIDType) =>
  sql<UUIDType>`(${queryBuilder
    .select({ courseVersionId: learnerRun.courseVersionId })
    .from(learnerRun)
    .where(and(eq(learnerRun.id, learningStateId), eq(learnerRun.courseId, courseId)))})`;

const activeRunCourseVersionId = (courseId: CourseIdReference, studentId: UUIDType | SQLWrapper) =>
  sql<UUIDType>`(${queryBuilder
    .select({ courseVersionId: learnerRun.courseVersionId })
    .from(learnerRun)
    .where(and(eq(learnerRun.courseId, courseId), eq(learnerRun.studentId, studentId)))
    .orderBy(desc(learnerRun.kind))
    .limit(1)})`;

/**
 * The version a learner sees: the run pinned for this request when it belongs to the course,
 * otherwise their repetition run, otherwise their current run, otherwise the current published
 * version (learners who haven't started).
 */
const learnerCourseVersionId = (courseId: CourseIdReference, studentId: UUIDType | SQLWrapper) => {
  const pinnedLearningStateId = courseLearningContext.getStore()?.learningStateId;
  const runVersionIds = pinnedLearningStateId
    ? [
        pinnedRunCourseVersionId(courseId, pinnedLearningStateId),
        activeRunCourseVersionId(courseId, studentId),
      ]
    : [activeRunCourseVersionId(courseId, studentId)];

  return sql<UUIDType>`COALESCE(${sql.join(
    [...runVersionIds, currentPublishedCourseVersionId(courseId)],
    sql`, `,
  )})`;
};

/**
 * The single place that decides which version of a course a reader sees:
 * - learners see the version of their run, or the current published version before they start;
 * - catalog, sharing and exports see the current published version;
 * - authoring sees the version editors write to: the draft, or the current published version.
 */
export const resolvedCourseVersionId = (
  courseId: CourseIdReference,
  viewer: CourseVersionViewer,
): SQL<UUIDType> =>
  match(viewer)
    .with({ audience: COURSE_VERSION_AUDIENCES.LEARNER }, ({ studentId }) =>
      learnerCourseVersionId(courseId, studentId),
    )
    .with({ audience: COURSE_VERSION_AUDIENCES.PUBLISHED }, () =>
      currentPublishedCourseVersionId(courseId),
    )
    .with(
      { audience: COURSE_VERSION_AUDIENCES.AUTHORING },
      () =>
        sql<UUIDType>`COALESCE(${draftCourseVersionId(courseId)}, ${currentPublishedCourseVersionId(
          courseId,
        )})`,
    )
    .exhaustive();

/** Limits `chapters` to the course's chapters in the version the viewer sees. */
export const chaptersOfCourseVersion = (
  courseId: CourseIdReference,
  viewer: CourseVersionViewer,
): SQL =>
  sql`${and(
    eq(chapters.courseId, courseId),
    eq(chapters.courseVersionId, resolvedCourseVersionId(courseId, viewer)),
  )}`;

export const learnerCourseVersionViewer = (
  studentId: UUIDType | SQLWrapper,
): CourseVersionViewer => ({ audience: COURSE_VERSION_AUDIENCES.LEARNER, studentId });

export const COURSE_VERSION_VIEWERS = {
  PUBLISHED: { audience: COURSE_VERSION_AUDIENCES.PUBLISHED },
  AUTHORING: { audience: COURSE_VERSION_AUDIENCES.AUTHORING },
} as const satisfies Record<string, CourseVersionViewer>;

/** Limits `chapters` to each of the given courses' chapters in the version the viewer sees. */
export const chaptersOfEachCourseVersion = (
  courseIds: UUIDType[],
  viewer: CourseVersionViewer,
): SQL =>
  sql`${and(
    inArray(chapters.courseId, courseIds),
    eq(chapters.courseVersionId, resolvedCourseVersionId(chapters.courseId, viewer)),
  )}`;

/**
 * Limits `chapters` to the course's chapters in every version. Use only where results across all
 * versions belong together: learner results, cleanup on deletion or reset, and legacy progress.
 */
export const chaptersOfAllCourseVersions = (courseId: CourseIdReference): SQL =>
  sql`${eq(chapters.courseId, courseId)}`;

/** Limits `chapters` to every version of the given courses, for changes that apply to whole courses. */
export const chaptersOfAllVersionsOfCourses = (courseIds: UUIDType[] | SQLWrapper): SQL =>
  sql`${inArray(chapters.courseId, courseIds)}`;
