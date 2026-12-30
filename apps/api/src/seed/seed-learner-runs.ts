import {
  COURSE_LEARNING_STATE_KINDS,
  COURSE_PROGRESS_STATUSES,
  COURSE_VERSION_STATUSES,
} from "@repo/shared";
import { and, desc, eq, inArray, isNotNull, isNull, min, ne, or, sql } from "drizzle-orm";

import { INITIAL_COURSE_VERSION_NUMBER } from "src/course-versions/course-version.constants";
import {
  certificates,
  chapters,
  courseLearningStates,
  courseVersions,
  studentChapterProgress,
  studentCourses,
  studentLessonProgress,
} from "src/storage/schema";

import type { DatabasePg, UUIDType } from "src/common";

type SeededRun = { id: UUIDType; studentId: UUIDType; courseId: UUIDType };

/**
 * Puts seeded learners on their course's published version, as opening the course would: every
 * learner who started gets a run on that version holding their progress, and certificates record
 * the version they were completed on. Run it after a seed has written enrollments and progress.
 */
export async function attachSeededLearningToCourseVersions(db: DatabasePg, tenantId: UUIDType) {
  await backdateInitialVersionsToEarliestLearning(db, tenantId);
  const runs = await startRunsForStartedEnrollments(db, tenantId);
  await attachProgressToRuns(db, runs);
  await stampCertificatesWithCompletedVersion(db, tenantId);
}

/**
 * Seeded progress is dated in the past, often before the seeded 1.0 was published. Completions
 * dated before a version count as "before versioning", so 1.0 is moved back to the first learning.
 */
async function backdateInitialVersionsToEarliestLearning(db: DatabasePg, tenantId: UUIDType) {
  const earliestEnrollments = await db
    .select({
      courseId: studentCourses.courseId,
      earliestEnrolledAt: min(studentCourses.enrolledAt),
      earliestCompletedAt: min(studentCourses.completedAt),
    })
    .from(studentCourses)
    .where(eq(studentCourses.tenantId, tenantId))
    .groupBy(studentCourses.courseId);

  const earliestLessonProgress = await db
    .select({
      courseId: chapters.courseId,
      earliestStartedAt: min(studentLessonProgress.createdAt),
      earliestCompletedAt: min(studentLessonProgress.completedAt),
    })
    .from(studentLessonProgress)
    .innerJoin(chapters, eq(chapters.id, studentLessonProgress.chapterId))
    .where(eq(studentLessonProgress.tenantId, tenantId))
    .groupBy(chapters.courseId);

  const earliestCertificates = await db
    .select({ courseId: certificates.courseId, earliestIssuedAt: min(certificates.issuedAt) })
    .from(certificates)
    .where(eq(certificates.tenantId, tenantId))
    .groupBy(certificates.courseId);

  const learningDatesByCourseId = new Map<UUIDType, Array<string | null>>();
  const addLearningDates = (courseId: UUIDType | null, dates: Array<string | null>) => {
    if (!courseId) return;
    learningDatesByCourseId.set(courseId, [
      ...(learningDatesByCourseId.get(courseId) ?? []),
      ...dates,
    ]);
  };

  earliestEnrollments.forEach(({ courseId, earliestEnrolledAt, earliestCompletedAt }) =>
    addLearningDates(courseId, [earliestEnrolledAt, earliestCompletedAt]),
  );
  earliestLessonProgress.forEach(({ courseId, earliestStartedAt, earliestCompletedAt }) =>
    addLearningDates(courseId, [earliestStartedAt, earliestCompletedAt]),
  );
  earliestCertificates.forEach(({ courseId, earliestIssuedAt }) =>
    addLearningDates(courseId, [earliestIssuedAt]),
  );

  for (const [courseId, learningDates] of learningDatesByCourseId) {
    const knownDates = learningDates.filter((date): date is string => Boolean(date));
    if (!knownDates.length) continue;

    await db
      .update(courseVersions)
      .set({
        publishedAt: sql`least(${courseVersions.publishedAt}, ${sql.join(
          knownDates.map((date) => sql`${date}::timestamptz`),
          sql`, `,
        )})`,
      })
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
          eq(courseVersions.major, INITIAL_COURSE_VERSION_NUMBER.MAJOR),
          eq(courseVersions.minor, INITIAL_COURSE_VERSION_NUMBER.MINOR),
        ),
      );
  }
}

/** Learners who never started keep no run, so they start on whatever version is newest. */
async function startRunsForStartedEnrollments(
  db: DatabasePg,
  tenantId: UUIDType,
): Promise<SeededRun[]> {
  const learnersWithLessonProgress = db
    .selectDistinct({ studentId: studentLessonProgress.studentId, courseId: chapters.courseId })
    .from(studentLessonProgress)
    .innerJoin(chapters, eq(chapters.id, studentLessonProgress.chapterId))
    .where(eq(studentLessonProgress.tenantId, tenantId))
    .as("learners_with_lesson_progress");

  const startedEnrollments = await db
    .select({
      studentId: studentCourses.studentId,
      courseId: studentCourses.courseId,
      enrolledAt: studentCourses.enrolledAt,
      completedAt: studentCourses.completedAt,
      finishedChapterCount: studentCourses.finishedChapterCount,
    })
    .from(studentCourses)
    .leftJoin(
      learnersWithLessonProgress,
      and(
        eq(learnersWithLessonProgress.studentId, studentCourses.studentId),
        eq(learnersWithLessonProgress.courseId, studentCourses.courseId),
      ),
    )
    .leftJoin(
      courseLearningStates,
      and(
        eq(courseLearningStates.studentId, studentCourses.studentId),
        eq(courseLearningStates.courseId, studentCourses.courseId),
        eq(courseLearningStates.kind, COURSE_LEARNING_STATE_KINDS.CURRENT),
      ),
    )
    .where(
      and(
        eq(studentCourses.tenantId, tenantId),
        isNull(courseLearningStates.id),
        or(
          ne(studentCourses.progress, COURSE_PROGRESS_STATUSES.NOT_STARTED),
          isNotNull(studentCourses.completedAt),
          isNotNull(learnersWithLessonProgress.studentId),
        ),
      ),
    );

  const runs: SeededRun[] = [];

  for (const enrollment of startedEnrollments) {
    const [publishedVersion] = await db
      .select({ id: courseVersions.id })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, enrollment.courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
        ),
      )
      .orderBy(desc(courseVersions.major))
      .limit(1);
    if (!publishedVersion) continue;

    const [run] = await db
      .insert(courseLearningStates)
      .values({
        tenantId,
        courseId: enrollment.courseId,
        courseVersionId: publishedVersion.id,
        studentId: enrollment.studentId,
        kind: COURSE_LEARNING_STATE_KINDS.CURRENT,
        completedAt: enrollment.completedAt,
        finishedChapterCount: enrollment.finishedChapterCount ?? 0,
        createdAt: enrollment.enrolledAt ?? undefined,
      })
      .onConflictDoNothing()
      .returning({
        id: courseLearningStates.id,
        studentId: courseLearningStates.studentId,
        courseId: courseLearningStates.courseId,
      });

    if (run) runs.push(run);
  }

  return runs;
}

async function attachProgressToRuns(db: DatabasePg, runs: SeededRun[]) {
  for (const run of runs) {
    const courseChapterIds = db
      .select({ id: chapters.id })
      .from(chapters)
      .where(eq(chapters.courseId, run.courseId));

    await db
      .update(studentLessonProgress)
      .set({ learningStateId: run.id })
      .where(
        and(
          eq(studentLessonProgress.studentId, run.studentId),
          inArray(studentLessonProgress.chapterId, courseChapterIds),
          isNull(studentLessonProgress.learningStateId),
        ),
      );

    await db
      .update(studentChapterProgress)
      .set({ learningStateId: run.id })
      .where(
        and(
          eq(studentChapterProgress.studentId, run.studentId),
          eq(studentChapterProgress.courseId, run.courseId),
          isNull(studentChapterProgress.learningStateId),
        ),
      );
  }
}

async function stampCertificatesWithCompletedVersion(db: DatabasePg, tenantId: UUIDType) {
  const completedRuns = await db
    .select({
      studentId: courseLearningStates.studentId,
      courseId: courseLearningStates.courseId,
      major: courseVersions.major,
      minor: courseVersions.minor,
    })
    .from(courseLearningStates)
    .innerJoin(courseVersions, eq(courseVersions.id, courseLearningStates.courseVersionId))
    .where(
      and(
        eq(courseLearningStates.tenantId, tenantId),
        eq(courseLearningStates.kind, COURSE_LEARNING_STATE_KINDS.CURRENT),
        isNotNull(courseLearningStates.completedAt),
      ),
    );

  for (const run of completedRuns) {
    await db
      .update(certificates)
      .set({
        courseVersionNumber: `${run.major}.${run.minor ?? INITIAL_COURSE_VERSION_NUMBER.MINOR}`,
      })
      .where(
        and(
          eq(certificates.userId, run.studentId),
          eq(certificates.courseId, run.courseId),
          isNull(certificates.courseVersionNumber),
        ),
      );
  }
}
