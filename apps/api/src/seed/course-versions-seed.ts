import { faker } from "@faker-js/faker";
import {
  CERTIFICATE_STATUSES,
  COURSE_ENROLLMENT,
  COURSE_LEARNING_STATE_CLOSE_REASONS,
  COURSE_LEARNING_STATE_KINDS,
  COURSE_VERSION_STATUSES,
  LESSON_TYPES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
  type CourseLearningStateCloseReason,
  type CourseLearningStateKind,
} from "@repo/shared";
import { subDays } from "date-fns";
import * as dotenv from "dotenv";
import { and, asc, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { groupBy } from "lodash";
import postgres from "postgres";
import { match } from "ts-pattern";

import hashPassword from "../common/helpers/hashPassword";
import { buildJsonbField, setJsonbField } from "../common/helpers/sqlHelpers";
import { DEFAULT_STUDENT_SETTINGS } from "../settings/constants/settings.constants";
import {
  certificates,
  chapters,
  courseLearningStates,
  courses,
  coursesSummaryStats,
  courseVersionRevisions,
  courseVersions,
  credentials,
  lessons,
  settings,
  studentChapterProgress,
  studentCourses,
  studentLessonProgress,
  tenants,
  userOnboarding,
  users,
} from "../storage/schema";
import { toJsonbValue } from "../utils/jsonb";
import { settingsToJSONBuildObject } from "../utils/settings-to-json-build-object";
import { PROGRESS_STATUSES } from "../utils/types/progress.type";

import {
  COURSE_VERSIONS_SEED_COURSE,
  COURSE_VERSIONS_SEED_DAYS_AGO,
  COURSE_VERSIONS_SEED_FIRST_VERSION_CHAPTERS,
  COURSE_VERSIONS_SEED_JOURNEYS,
  COURSE_VERSIONS_SEED_LEARNER_PASSWORD,
  COURSE_VERSIONS_SEED_LEARNERS,
  COURSE_VERSIONS_SEED_LESSONS_CHANGED_IN_SECOND_VERSION,
  COURSE_VERSIONS_SEED_RANDOM_SEED,
  COURSE_VERSIONS_SEED_SECOND_VERSION_CHAPTERS,
  COURSE_VERSIONS_SEED_WORDING_FIX,
  type CourseVersionsSeedJourney,
} from "./course-versions-seed-data";
import {
  addEmailSuffix,
  assignSystemRoleToUser,
  createNiceCourses,
  getSeedTenantOrigins,
  getTenantEmailSuffix,
  insertSeedCourseVersionContent,
  refreshSeedSearchDocuments,
} from "./seed-helpers";

import type { DatabasePg, UUIDType } from "../common";
import type { CourseVersionWordingChange } from "../course-versions/comparison/course-version-comparison.types";

dotenv.config({ path: "./.env" });

if (!("DATABASE_URL" in process.env) && !("MIGRATOR_DATABASE_URL" in process.env)) {
  throw new Error("MIGRATOR_DATABASE_URL or DATABASE_URL not found on .env");
}

const connectionString = process.env.MIGRATOR_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error("MIGRATOR_DATABASE_URL or DATABASE_URL is empty");
const sqlConnect = postgres(connectionString);
const db = drizzle(sqlConnect) as DatabasePg;

const COURSE_LANGUAGE = SUPPORTED_LANGUAGES.EN;

type VersionLesson = Awaited<ReturnType<typeof findVersionLessons>>[number];
type LessonCompletion = { lesson: VersionLesson; completedAt: Date };
type SeededCourseVersions = {
  courseId: UUIDType;
  firstVersion: { id: UUIDType; number: string; lessons: VersionLesson[] };
  secondVersion: { id: UUIDType; number: string; lessons: VersionLesson[] };
};

/**
 * Adds a course with a version history on top of `pnpm db:seed`: 1.0, a wording fix to 1.1 and a
 * structural 2.0, with learners on each version, one who switched and certificates for both.
 * Turns course versioning on for the tenant. Skips tenants that already have the course.
 */
async function seedCourseVersions() {
  faker.seed(COURSE_VERSIONS_SEED_RANDOM_SEED);

  try {
    for (const origin of getSeedTenantOrigins()) {
      await seedTenant(origin);
    }
  } finally {
    await sqlConnect.end();
  }
}

async function seedTenant(origin: string) {
  const [tenant] = await db.select().from(tenants).where(eq(tenants.host, origin));
  if (!tenant) {
    console.log(`⏭️  ${origin}: tenant not found, run pnpm db:seed first`);
    return;
  }

  const emailSuffix = getTenantEmailSuffix(origin);
  const authorId = await findUserId(tenant.id, addEmailSuffix("admin@example.com", emailSuffix));
  if (!authorId) {
    console.log(`⏭️  ${origin}: admin@example.com missing, run pnpm db:seed first`);
    return;
  }

  if (await hasVersionedCourse(tenant.id)) {
    console.log(`⏭️  ${origin}: versioned course already seeded`);
    return;
  }

  await enableCourseVersioning(tenant.id);
  const seededCourse = await createCourseWithVersionHistory(tenant.id, authorId);

  for (const { emailKey, journey } of COURSE_VERSIONS_SEED_LEARNERS) {
    const learnerId = await findOrCreateLearnerWithLogin(
      tenant.id,
      addEmailSuffix(`user+versions+${emailKey}@example.com`, emailSuffix),
    );
    await enrollLearnerOnJourney(tenant.id, learnerId, seededCourse, journey);
  }

  await db
    .insert(coursesSummaryStats)
    .values({ courseId: seededCourse.courseId, authorId, tenantId: tenant.id });
  await refreshSeedSearchDocuments(db, tenant.id);

  console.log(
    `✅ ${origin}: "${COURSE_VERSIONS_SEED_COURSE.title}" with versions ${seededCourse.firstVersion.number} and ${seededCourse.secondVersion.number}, ` +
      `${COURSE_VERSIONS_SEED_LEARNERS.length} learners (user+versions+…@example.com, password "${COURSE_VERSIONS_SEED_LEARNER_PASSWORD}"); course versioning is on`,
  );
}

async function findUserId(tenantId: UUIDType, email: string) {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.tenantId, tenantId), eq(users.email, email)));

  return user?.id ?? null;
}

async function hasVersionedCourse(tenantId: UUIDType) {
  const tenantCourses = await db
    .select({ title: courses.title })
    .from(courses)
    .where(eq(courses.tenantId, tenantId));

  return tenantCourses.some(
    ({ title }) =>
      (title as Record<string, string> | null)?.[COURSE_LANGUAGE] ===
      COURSE_VERSIONS_SEED_COURSE.title,
  );
}

async function enableCourseVersioning(tenantId: UUIDType) {
  await db
    .update(settings)
    .set({ settings: setJsonbField(settings.settings, "courseVersioningEnabled", true) })
    .where(and(eq(settings.tenantId, tenantId), isNull(settings.userId)));
}

/** 1.0 goes out first, a wording fix makes it 1.1, then 2.0 adds a lesson and changes a quiz. */
async function createCourseWithVersionHistory(
  tenantId: UUIDType,
  authorId: UUIDType,
): Promise<SeededCourseVersions> {
  const firstPublishedAt = daysAgo(COURSE_VERSIONS_SEED_DAYS_AGO.FIRST_VERSION_PUBLISHED);
  const [course] = await createNiceCourses(
    [authorId],
    db,
    [
      {
        ...COURSE_VERSIONS_SEED_COURSE,
        status: "published",
        priceInCents: 0,
        language: COURSE_LANGUAGE,
        thumbnailS3Key: faker.image.urlPicsumPhotos(),
        hasCertificate: true,
        chapters: COURSE_VERSIONS_SEED_FIRST_VERSION_CHAPTERS,
      },
    ],
    tenantId,
  );

  await db
    .update(courses)
    .set({ createdAt: firstPublishedAt.toISOString() })
    .where(eq(courses.id, course.id));
  const [firstVersion] = await db
    .update(courseVersions)
    .set({ publishedAt: firstPublishedAt.toISOString(), publishedById: authorId })
    .where(eq(courseVersions.courseId, course.id))
    .returning({ id: courseVersions.id });

  await publishWordingFix(firstVersion.id, authorId, tenantId);
  const secondVersionId = await publishSecondVersion(course.id, authorId, tenantId);

  return {
    courseId: course.id,
    firstVersion: {
      id: firstVersion.id,
      number: "1.1",
      lessons: await findVersionLessons(firstVersion.id),
    },
    secondVersion: {
      id: secondVersionId,
      number: "2.0",
      lessons: await findVersionLessons(secondVersionId),
    },
  };
}

async function publishWordingFix(versionId: UUIDType, authorId: UUIDType, tenantId: UUIDType) {
  const fixedLesson = (await findVersionLessons(versionId)).find(
    ({ title }) => title === COURSE_VERSIONS_SEED_WORDING_FIX.lessonTitle,
  );
  if (!fixedLesson) throw new Error("The lesson the wording fix changes was not seeded");

  await db
    .update(lessons)
    .set({ description: buildJsonbField(COURSE_LANGUAGE, COURSE_VERSIONS_SEED_WORDING_FIX.after) })
    .where(eq(lessons.id, fixedLesson.id));
  await db.update(courseVersions).set({ minor: 1 }).where(eq(courseVersions.id, versionId));

  const wordingChange: CourseVersionWordingChange = {
    source: "lessons",
    field: "description",
    lessonLineageId: fixedLesson.lineageId,
    publishedRowId: fixedLesson.id,
    before: { [COURSE_LANGUAGE]: COURSE_VERSIONS_SEED_WORDING_FIX.before },
    after: { [COURSE_LANGUAGE]: COURSE_VERSIONS_SEED_WORDING_FIX.after },
  };
  await db.insert(courseVersionRevisions).values({
    courseVersionId: versionId,
    minor: 1,
    publishedById: authorId,
    publishedAt: daysAgo(COURSE_VERSIONS_SEED_DAYS_AGO.WORDING_FIX_PUBLISHED).toISOString(),
    changes: toJsonbValue([wordingChange]),
    tenantId,
  });
}

/** Chapters and lessons kept from 1.1 take its lineage, so switching learners keep that work. */
async function publishSecondVersion(courseId: UUIDType, authorId: UUIDType, tenantId: UUIDType) {
  const firstVersionLessons = await findCourseLessonsOfOnlyVersion(courseId);
  const publishedAt = daysAgo(COURSE_VERSIONS_SEED_DAYS_AGO.SECOND_VERSION_PUBLISHED);

  const [secondVersion] = await db
    .insert(courseVersions)
    .values({
      courseId,
      status: COURSE_VERSION_STATUSES.PUBLISHED,
      major: 2,
      minor: 0,
      publishedById: authorId,
      publishedAt: publishedAt.toISOString(),
      tenantId,
    })
    .returning({ id: courseVersions.id });

  const secondVersionChapters = await insertSeedCourseVersionContent(db, {
    courseId,
    courseVersionId: secondVersion.id,
    creatorUserId: authorId,
    chapters: COURSE_VERSIONS_SEED_SECOND_VERSION_CHAPTERS,
    courseLanguage: COURSE_LANGUAGE,
    createdAt: publishedAt.toISOString(),
    tenantId,
  });

  for (const chapter of secondVersionChapters) {
    const keptLessons = firstVersionLessons.filter(
      ({ chapterTitle }) => chapterTitle === chapter.title,
    );
    const [keptChapter] = keptLessons;
    if (keptChapter) {
      await db
        .update(chapters)
        .set({ lineageId: keptChapter.chapterLineageId })
        .where(eq(chapters.id, chapter.id));
    }

    for (const lesson of chapter.lessons) {
      const keptLesson = keptLessons.find(({ title }) => title === lesson.title);
      if (!keptLesson) continue;

      await db
        .update(lessons)
        .set({ lineageId: keptLesson.lineageId })
        .where(eq(lessons.id, lesson.id));
    }
  }

  await db
    .update(courses)
    .set({ chapterCount: secondVersionChapters.length })
    .where(eq(courses.id, courseId));

  return secondVersion.id;
}

async function findCourseLessonsOfOnlyVersion(courseId: UUIDType) {
  const [onlyVersion] = await db
    .select({ id: courseVersions.id })
    .from(courseVersions)
    .where(eq(courseVersions.courseId, courseId));

  return findVersionLessons(onlyVersion.id);
}

async function findVersionLessons(versionId: UUIDType) {
  const versionLessons = await db
    .select({
      id: lessons.id,
      lineageId: lessons.lineageId,
      title: lessons.title,
      type: lessons.type,
      chapterId: chapters.id,
      chapterLineageId: chapters.lineageId,
      chapterTitle: chapters.title,
      chapterLessonCount: chapters.lessonCount,
    })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .where(eq(chapters.courseVersionId, versionId))
    .orderBy(asc(chapters.displayOrder), asc(lessons.displayOrder));

  return versionLessons.map((lesson) => ({
    ...lesson,
    title: lesson.title[COURSE_LANGUAGE] ?? "",
    chapterTitle: (lesson.chapterTitle as Record<string, string>)[COURSE_LANGUAGE] ?? "",
  }));
}

async function findOrCreateLearnerWithLogin(tenantId: UUIDType, email: string) {
  const existingLearnerId = await findUserId(tenantId, email);
  if (existingLearnerId) return existingLearnerId;

  const [learner] = await db
    .insert(users)
    .values({
      email,
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      tenantId,
    })
    .returning({ id: users.id });

  await db.insert(credentials).values({
    userId: learner.id,
    password: await hashPassword(COURSE_VERSIONS_SEED_LEARNER_PASSWORD),
    requiresPasswordChange: false,
    tenantId,
  });
  await db.insert(userOnboarding).values({ userId: learner.id, tenantId });
  await db.insert(settings).values({
    userId: learner.id,
    settings: settingsToJSONBuildObject(DEFAULT_STUDENT_SETTINGS),
    tenantId,
  });
  await assignSystemRoleToUser(db, learner.id, tenantId, SYSTEM_ROLE_SLUGS.STUDENT);

  return learner.id;
}

/** Lessons completed one a day from the given day, oldest first. */
const completeLessonsDaily = (lessonsToComplete: VersionLesson[], firstDayAgo: number) =>
  lessonsToComplete.map((lesson, index) => ({ lesson, completedAt: daysAgo(firstDayAgo - index) }));

async function enrollLearnerOnJourney(
  tenantId: UUIDType,
  learnerId: UUIDType,
  { courseId, firstVersion, secondVersion }: SeededCourseVersions,
  journey: CourseVersionsSeedJourney,
) {
  const run = (
    courseVersionId: UUIDType,
    completions: LessonCompletion[],
    options: Partial<Omit<SeededRun, "courseVersionId" | "completions">> = {},
  ) =>
    recordRun(tenantId, learnerId, courseId, {
      courseVersionId,
      completions,
      startedAt: completions[0]?.completedAt ?? daysAgo(1),
      ...options,
    });

  await match(journey)
    .with(COURSE_VERSIONS_SEED_JOURNEYS.COMPLETED_FIRST_VERSION, async () => {
      const completions = completeLessonsDaily(firstVersion.lessons, 70);
      const completedAt = lastCompletion(completions);
      await run(firstVersion.id, completions, { completedAt });
      await recordEnrollment(tenantId, learnerId, courseId, completions, completedAt);
      await recordCertificate(tenantId, learnerId, courseId, firstVersion, completedAt);
    })
    .with(COURSE_VERSIONS_SEED_JOURNEYS.IN_PROGRESS_ON_FIRST_VERSION, async () => {
      const completions = completeLessonsDaily(firstVersion.lessons.slice(0, 2), 50);
      await run(firstVersion.id, completions);
      await recordEnrollment(tenantId, learnerId, courseId, completions, null);
    })
    .with(COURSE_VERSIONS_SEED_JOURNEYS.SWITCHED_TO_SECOND_VERSION, async () => {
      const switchedAt = daysAgo(10);
      const firstVersionCompletions = completeLessonsDaily(firstVersion.lessons.slice(0, 3), 45);
      await run(firstVersion.id, firstVersionCompletions, {
        kind: COURSE_LEARNING_STATE_KINDS.CLOSED,
        closedAt: switchedAt,
        closeReason: COURSE_LEARNING_STATE_CLOSE_REASONS.SWITCHED_VERSION,
      });

      const carriedCompletions = carryOverToSecondVersion(
        firstVersionCompletions,
        secondVersion.lessons,
      );
      await run(secondVersion.id, carriedCompletions, { startedAt: switchedAt });
      await recordEnrollment(tenantId, learnerId, courseId, carriedCompletions, null);
    })
    .with(COURSE_VERSIONS_SEED_JOURNEYS.IN_PROGRESS_ON_SECOND_VERSION, async () => {
      const completions = completeLessonsDaily(secondVersion.lessons.slice(0, 1), 15);
      await run(secondVersion.id, completions);
      await recordEnrollment(tenantId, learnerId, courseId, completions, null);
    })
    .with(COURSE_VERSIONS_SEED_JOURNEYS.COMPLETED_SECOND_VERSION, async () => {
      const completions = completeLessonsDaily(secondVersion.lessons, 12);
      const completedAt = lastCompletion(completions);
      await run(secondVersion.id, completions, { completedAt });
      await recordEnrollment(tenantId, learnerId, courseId, completions, completedAt);
      await recordCertificate(tenantId, learnerId, courseId, secondVersion, completedAt);
    })
    .with(COURSE_VERSIONS_SEED_JOURNEYS.NOT_STARTED, () =>
      recordEnrollment(tenantId, learnerId, courseId, [], null),
    )
    .exhaustive();
}

/** A switch keeps completions of lessons that 2.0 kept unchanged; changed and new lessons reset. */
const carryOverToSecondVersion = (
  firstVersionCompletions: LessonCompletion[],
  secondVersionLessons: VersionLesson[],
) =>
  firstVersionCompletions.flatMap(({ lesson, completedAt }) => {
    const keptLesson = secondVersionLessons.find(
      ({ lineageId, title }) =>
        lineageId === lesson.lineageId &&
        !COURSE_VERSIONS_SEED_LESSONS_CHANGED_IN_SECOND_VERSION.includes(title),
    );

    return keptLesson ? [{ lesson: keptLesson, completedAt }] : [];
  });

type SeededRun = {
  courseVersionId: UUIDType;
  completions: LessonCompletion[];
  startedAt: Date;
  completedAt?: Date;
  kind?: CourseLearningStateKind;
  closedAt?: Date;
  closeReason?: CourseLearningStateCloseReason;
};

async function recordRun(
  tenantId: UUIDType,
  learnerId: UUIDType,
  courseId: UUIDType,
  {
    courseVersionId,
    completions,
    startedAt,
    completedAt,
    kind = COURSE_LEARNING_STATE_KINDS.CURRENT,
    closedAt,
    closeReason,
  }: SeededRun,
) {
  const finishedChapters = countFinishedChapters(completions);
  const [run] = await db
    .insert(courseLearningStates)
    .values({
      tenantId,
      courseId,
      courseVersionId,
      studentId: learnerId,
      kind,
      completedAt: completedAt?.toISOString() ?? null,
      finishedChapterCount: finishedChapters.length,
      closedAt: closedAt?.toISOString() ?? null,
      closeReason: closeReason ?? null,
      createdAt: startedAt.toISOString(),
    })
    .returning({ id: courseLearningStates.id });

  if (!completions.length) return;

  await db.insert(studentLessonProgress).values(
    completions.map(({ lesson, completedAt: lessonCompletedAt }) => ({
      tenantId,
      studentId: learnerId,
      lessonId: lesson.id,
      chapterId: lesson.chapterId,
      learningStateId: run.id,
      isStarted: true,
      completedAt: lessonCompletedAt.toISOString(),
      quizScore: lesson.type === LESSON_TYPES.QUIZ ? 100 : null,
      attempts: lesson.type === LESSON_TYPES.QUIZ ? 1 : null,
      isQuizPassed: lesson.type === LESSON_TYPES.QUIZ ? true : null,
      createdAt: lessonCompletedAt.toISOString(),
      updatedAt: lessonCompletedAt.toISOString(),
    })),
  );

  const completionsByChapterId = groupBy(completions, ({ lesson }) => lesson.chapterId);
  await db.insert(studentChapterProgress).values(
    Object.entries(completionsByChapterId).map(([chapterId, chapterCompletions]) => ({
      tenantId,
      studentId: learnerId,
      courseId,
      chapterId,
      learningStateId: run.id,
      completedLessonCount: chapterCompletions.length,
      completedAt: finishedChapters.includes(chapterId)
        ? lastCompletion(chapterCompletions).toISOString()
        : null,
    })),
  );
}

async function recordEnrollment(
  tenantId: UUIDType,
  learnerId: UUIDType,
  courseId: UUIDType,
  currentRunCompletions: LessonCompletion[],
  completedAt: Date | null,
) {
  const progress = match({ completedAt, started: currentRunCompletions.length > 0 })
    .with({ completedAt: null, started: false }, () => PROGRESS_STATUSES.NOT_STARTED)
    .with({ completedAt: null, started: true }, () => PROGRESS_STATUSES.IN_PROGRESS)
    .otherwise(() => PROGRESS_STATUSES.COMPLETED);
  const firstActivityAt = currentRunCompletions[0]?.completedAt ?? daysAgo(30);

  await db.insert(studentCourses).values({
    tenantId,
    studentId: learnerId,
    courseId,
    status: COURSE_ENROLLMENT.ENROLLED,
    progress,
    finishedChapterCount: countFinishedChapters(currentRunCompletions).length,
    enrolledAt: subDays(firstActivityAt, 1).toISOString(),
    completedAt: completedAt?.toISOString() ?? null,
    lastOpenedAt: currentRunCompletions.length
      ? lastCompletion(currentRunCompletions).toISOString()
      : null,
  });
}

async function recordCertificate(
  tenantId: UUIDType,
  learnerId: UUIDType,
  courseId: UUIDType,
  completedVersion: { id: UUIDType; number: string },
  completedAt: Date,
) {
  await db.insert(certificates).values({
    tenantId,
    userId: learnerId,
    courseId,
    status: CERTIFICATE_STATUSES.ACTIVE,
    issuedAt: completedAt.toISOString(),
    courseVersionNumber: completedVersion.number,
  });
}

const countFinishedChapters = (completions: LessonCompletion[]) =>
  Object.entries(groupBy(completions, ({ lesson }) => lesson.chapterId)).flatMap(
    ([chapterId, chapterCompletions]) =>
      chapterCompletions.length >= (chapterCompletions[0]?.lesson.chapterLessonCount ?? 0)
        ? [chapterId]
        : [],
  );

const lastCompletion = (completions: LessonCompletion[]) =>
  completions.reduce(
    (latest, { completedAt }) => (completedAt > latest ? completedAt : latest),
    completions[0]?.completedAt ?? new Date(),
  );

function daysAgo(days: number) {
  return subDays(new Date(), days);
}

if (require.main === module) {
  seedCourseVersions()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("❌ Course versions seed failed:", error);
      process.exit(1);
    });
}
