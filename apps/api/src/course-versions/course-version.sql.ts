import { COURSE_LEARNING_STATE_KINDS, COURSE_VERSION_STATUSES } from "@repo/shared";
import { and, desc, eq, inArray, lte, max, sql } from "drizzle-orm";
import { alias, QueryBuilder } from "drizzle-orm/pg-core";
import { match } from "ts-pattern";

import { courseLearningContext } from "src/course-repetition/course-learning-context";
import {
  activeLearningStateFirst,
  openLearningState,
} from "src/course-repetition/course-learning-state.sql";
import {
  chapters,
  courseLearningStates,
  courses,
  courseVersionRevisions,
  courseVersions,
} from "src/storage/schema";

import {
  COURSE_VERSION_AUDIENCES,
  INITIAL_COURSE_VERSION_NUMBER,
} from "./course-version.constants";

import type { CourseVersionViewer } from "./course-version.types";
import type { SupportedLanguages } from "@repo/shared";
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
    .where(
      and(
        eq(learnerRun.courseId, courseId),
        eq(learnerRun.studentId, studentId),
        openLearningState(learnerRun),
      ),
    )
    .orderBy(...activeLearningStateFirst(learnerRun))
    .limit(1)})`;

const currentRunCourseVersionId = (courseId: CourseIdReference, studentId: UUIDType | SQLWrapper) =>
  sql<UUIDType>`(${queryBuilder
    .select({ courseVersionId: learnerRun.courseVersionId })
    .from(learnerRun)
    .where(
      and(
        eq(learnerRun.courseId, courseId),
        eq(learnerRun.studentId, studentId),
        eq(learnerRun.kind, COURSE_LEARNING_STATE_KINDS.CURRENT),
      ),
    )
    .orderBy(desc(learnerRun.createdAt))
    .limit(1)})`;

/**
 * The version of the learner's current run, where their course progress and completion are
 * recorded, otherwise the current published version. A repetition run does not change it, so a
 * completed course keeps reporting the version the learner completed.
 */
export const learnerCurrentRunVersionId = (
  courseId: CourseIdReference,
  studentId: UUIDType | SQLWrapper,
): SQL<UUIDType> =>
  sql<UUIDType>`COALESCE(${currentRunCourseVersionId(
    courseId,
    studentId,
  )}, ${currentPublishedCourseVersionId(courseId)})`;

/** Limits `chapters` to the version of the learner's current run, see `learnerCurrentRunVersionId`. */
export const chaptersOfLearnerCurrentRunVersion = (
  courseId: CourseIdReference,
  studentId: UUIDType | SQLWrapper,
): SQL =>
  sql`${and(
    eq(chapters.courseId, courseId),
    eq(chapters.courseVersionId, learnerCurrentRunVersionId(courseId, studentId)),
  )}`;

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
 * - authoring sees the version editors write to: the draft, or the current published version;
 * - an exact viewer reads one given version, such as the version a learner is switching from.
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
    .with(
      { audience: COURSE_VERSION_AUDIENCES.EXACT },
      ({ courseVersionId }) => sql<UUIDType>`${courseVersionId}::uuid`,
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

export const exactCourseVersionViewer = (courseVersionId: UUIDType): CourseVersionViewer => ({
  audience: COURSE_VERSION_AUDIENCES.EXACT,
  courseVersionId,
});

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

/**
 * The languages editors work in: the draft's pending languages when it changed them, otherwise
 * the course's. The query must include `courses`.
 */
export const authoringCourseLocales = (courseId: CourseIdReference) =>
  sql<SupportedLanguages[]>`COALESCE((${queryBuilder
    .select({ locales: resolvedVersion.pendingAvailableLocales })
    .from(resolvedVersion)
    .where(
      and(
        eq(resolvedVersion.courseId, courseId),
        eq(resolvedVersion.status, COURSE_VERSION_STATUSES.DRAFT),
      ),
    )}), ${courses.availableLocales})`;

/**
 * The languages of content in a version: a draft's pending languages, otherwise the course's.
 * The query must include `courses` and `course_versions`.
 */
export const courseVersionLocales = () =>
  sql<
    SupportedLanguages[]
  >`COALESCE(${courseVersions.pendingAvailableLocales}, ${courses.availableLocales})`;

/**
 * The minor number a version had at the given moment. Wording publishes raise a version's minor in
 * place, so a completion keeps the number that was live when the learner completed it.
 */
export const courseVersionMinorAt = (
  courseVersionId: SQLWrapper | UUIDType,
  moment: SQLWrapper | string,
) =>
  sql<number>`COALESCE((${queryBuilder
    .select({ minor: max(courseVersionRevisions.minor) })
    .from(courseVersionRevisions)
    .where(
      and(
        eq(courseVersionRevisions.courseVersionId, courseVersionId),
        lte(courseVersionRevisions.publishedAt, moment),
      ),
    )}), ${INITIAL_COURSE_VERSION_NUMBER.MINOR})`;
