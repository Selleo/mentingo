import { faker } from "@faker-js/faker";
import {
  COURSE_STATUSES,
  LEARNING_PATH_ENROLLMENT_TYPES,
  LEARNING_PATH_STATUSES,
  SYSTEM_ROLE_SLUGS,
  requireDefined,
} from "@repo/shared";
import * as dotenv from "dotenv";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { sampleSize } from "lodash";
import postgres from "postgres";

import {
  assessments,
  chapters,
  courses,
  groupUsers,
  groups,
  learningPathCourses,
  learningPaths,
  lessons,
  studentLearningPathCourses,
  studentLearningPaths,
  tenants,
  users,
} from "../storage/schema";

import {
  REPORTS_SEED_COURSE_IDLE_DAYS,
  REPORTS_SEED_ENROLLMENTS_PER_LEARNER,
  REPORTS_SEED_GROUPS,
  REPORTS_SEED_LEARNER_COUNT,
  REPORTS_SEED_MARKER_EMAIL,
  REPORTS_SEED_PATH,
  REPORTS_SEED_RANDOM_SEED,
  REPORTS_SEED_OUTCOMES,
} from "./reports-seed-data";
import { enrollLearner } from "./reports-seed-enrollments";
import { localizedText, pickOutcome, toPathProgress } from "./reports-seed.utils";
import {
  addEmailSuffix,
  assignSystemRoleToUser,
  getSeedTenantOrigins,
  getTenantEmailSuffix,
} from "./seed-helpers";
import { attachSeededLearningToCourseVersions } from "./seed-learner-runs";

import type { ReportsSeedCourse } from "./seed.types";
import type { DatabasePg, UUIDType } from "../common";

dotenv.config({ path: "./.env" });

if (!("DATABASE_URL" in process.env) && !("MIGRATOR_DATABASE_URL" in process.env)) {
  throw new Error("MIGRATOR_DATABASE_URL or DATABASE_URL not found on .env");
}

const connectionString = requireDefined(
  process.env.MIGRATOR_DATABASE_URL || process.env.DATABASE_URL,
  "MIGRATOR_DATABASE_URL or DATABASE_URL is required",
);
const sqlConnect = postgres(connectionString);
const db = drizzle(sqlConnect) as DatabasePg;

/**
 * Adds report demo data on top of tenants that were already seeded with `pnpm db:seed`:
 * learners in groups, enrollments with lesson progress, graded quiz attempts, certificates
 * and one development path. Nothing is deleted; a tenant that already has the data is skipped.
 */
async function seedReports() {
  faker.seed(REPORTS_SEED_RANDOM_SEED);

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
  const [alreadySeeded] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, addEmailSuffix(REPORTS_SEED_MARKER_EMAIL, emailSuffix)));
  if (alreadySeeded) {
    console.log(`⏭️  ${origin}: report data already seeded`);
    return;
  }

  const seedCourses = await findPublishedCourses(tenant.id);
  if (!seedCourses.length) {
    console.log(`⏭️  ${origin}: no published courses to enroll learners in`);
    return;
  }

  const learnerIds = await createLearners(tenant.id, emailSuffix);
  const groupIdsByName = await createGroups(tenant.id, learnerIds);

  for (const learnerId of learnerIds) {
    const enrollmentCount = faker.number.int(REPORTS_SEED_ENROLLMENTS_PER_LEARNER);
    for (const course of sampleSize(seedCourses, enrollmentCount)) {
      await enrollLearner(db, tenant.id, learnerId, course, pickOutcome());
    }
  }

  const pathLearnerIds = await findGroupMembers(
    tenant.id,
    groupIdsByName.get(REPORTS_SEED_PATH.groupName),
  );
  await createDevelopmentPath(tenant.id, seedCourses, pathLearnerIds);
  await attachSeededLearningToCourseVersions(db, tenant.id);

  console.log(
    `✅ ${origin}: ${learnerIds.length} learners in ${groupIdsByName.size} groups with enrollments, progress, quiz attempts and certificates`,
  );
}

async function findPublishedCourses(tenantId: UUIDType): Promise<ReportsSeedCourse[]> {
  const publishedCourses = await db
    .select({ id: courses.id, authorId: courses.authorId })
    .from(courses)
    .where(
      and(
        eq(courses.tenantId, tenantId),
        eq(courses.isArchived, false),
        ne(courses.status, COURSE_STATUSES.DRAFT),
      ),
    )
    .orderBy(asc(courses.createdAt));
  if (!publishedCourses.length) return [];

  const courseLessons = await db
    .select({
      id: lessons.id,
      chapterId: lessons.chapterId,
      courseId: chapters.courseId,
      assessmentId: assessments.id,
    })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .leftJoin(assessments, eq(assessments.lessonId, lessons.id))
    .where(
      and(
        eq(lessons.tenantId, tenantId),
        inArray(
          chapters.courseId,
          publishedCourses.map(({ id }) => id),
        ),
      ),
    )
    .orderBy(asc(chapters.displayOrder), asc(lessons.displayOrder));

  return publishedCourses
    .map((course, index) => ({
      ...course,
      idleDays: REPORTS_SEED_COURSE_IDLE_DAYS[index % REPORTS_SEED_COURSE_IDLE_DAYS.length],
      lessons: courseLessons.filter(({ courseId }) => courseId === course.id),
    }))
    .filter(({ lessons: courseLessonList }) => courseLessonList.length > 0);
}

async function createLearners(tenantId: UUIDType, emailSuffix: string): Promise<UUIDType[]> {
  const learnerIds: UUIDType[] = [];

  for (let index = 1; index <= REPORTS_SEED_LEARNER_COUNT; index++) {
    const [learner] = await db
      .insert(users)
      .values({
        email: addEmailSuffix(`user+reports+${index}@example.com`, emailSuffix),
        firstName: faker.person.firstName(),
        lastName: faker.person.lastName(),
        tenantId,
      })
      .returning({ id: users.id });
    await assignSystemRoleToUser(db, learner.id, tenantId, SYSTEM_ROLE_SLUGS.STUDENT);
    learnerIds.push(learner.id);
  }

  return learnerIds;
}

/** Spreads learners across the groups; every fifth learner also joins a second group. */
async function createGroups(
  tenantId: UUIDType,
  learnerIds: UUIDType[],
): Promise<Map<string, UUIDType>> {
  const groupIdsByName = new Map<string, UUIDType>();

  for (const name of REPORTS_SEED_GROUPS) {
    const [group] = await db
      .insert(groups)
      .values({ name: localizedText(name), tenantId })
      .returning({ id: groups.id });
    groupIdsByName.set(name, group.id);
  }

  const groupIds = [...groupIdsByName.values()];
  const memberships = learnerIds.flatMap((userId, index) => {
    const primaryGroupId = groupIds[index % groupIds.length];
    const secondGroupId = groupIds[(index + 1) % groupIds.length];
    return index % 5 === 0
      ? [
          { userId, groupId: primaryGroupId, tenantId },
          { userId, groupId: secondGroupId, tenantId },
        ]
      : [{ userId, groupId: primaryGroupId, tenantId }];
  });
  await db.insert(groupUsers).values(memberships);

  return groupIdsByName;
}

async function findGroupMembers(
  tenantId: UUIDType,
  groupId: UUIDType | undefined,
): Promise<UUIDType[]> {
  if (!groupId) return [];

  const members = await db
    .select({ userId: groupUsers.userId })
    .from(groupUsers)
    .where(and(eq(groupUsers.tenantId, tenantId), eq(groupUsers.groupId, groupId)));
  return members.map(({ userId }) => userId);
}

/** One published path over the first courses, with every member of one group enrolled. */
async function createDevelopmentPath(
  tenantId: UUIDType,
  seedCourses: ReportsSeedCourse[],
  learnerIds: UUIDType[],
) {
  const pathCourses = seedCourses.slice(0, REPORTS_SEED_PATH.courseCount);
  const [path] = await db
    .insert(learningPaths)
    .values({
      title: localizedText(REPORTS_SEED_PATH.title),
      description: localizedText(REPORTS_SEED_PATH.description),
      status: LEARNING_PATH_STATUSES.PUBLISHED,
      authorId: pathCourses[0].authorId,
      tenantId,
    })
    .returning({ id: learningPaths.id });

  await db.insert(learningPathCourses).values(
    pathCourses.map((course, index) => ({
      learningPathId: path.id,
      courseId: course.id,
      displayOrder: index + 1,
      tenantId,
    })),
  );

  for (const learnerId of learnerIds) {
    const outcomes = pathCourses.map(() => pickOutcome());
    for (const [index, course] of pathCourses.entries()) {
      await enrollLearner(db, tenantId, learnerId, course, outcomes[index]);
    }

    const isCompleted = outcomes.every((outcome) => outcome === REPORTS_SEED_OUTCOMES.COMPLETED);
    const isStarted = outcomes.some((outcome) => outcome !== REPORTS_SEED_OUTCOMES.NOT_STARTED);
    await db.insert(studentLearningPaths).values({
      studentId: learnerId,
      learningPathId: path.id,
      progress: toPathProgress(isCompleted, isStarted),
      completedAt: isCompleted ? new Date().toISOString() : null,
      enrollmentType: LEARNING_PATH_ENROLLMENT_TYPES.GROUP,
      tenantId,
    });
    await db.insert(studentLearningPathCourses).values(
      pathCourses.map((course) => ({
        studentId: learnerId,
        learningPathId: path.id,
        courseId: course.id,
        tenantId,
      })),
    );
  }
}

if (require.main === module) {
  seedReports()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("Report seeding failed:", error);
      process.exit(1);
    });
}

export default seedReports;
