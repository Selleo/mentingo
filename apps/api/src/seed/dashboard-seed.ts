import { faker } from "@faker-js/faker";
import {
  CALENDAR_EVENT_STATUSES,
  CERTIFICATE_STATUSES,
  COURSE_ENROLLMENT,
  COURSE_STATUSES,
  LIVE_TRAINING_MEMBER_ROLES,
  LIVE_TRAINING_STATUSES,
  LIVE_TRAINING_VISIBILITY_SCOPES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { addDays, addMinutes, subDays } from "date-fns";
import * as dotenv from "dotenv";
import { and, asc, eq, gt, inArray, like, ne, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { match } from "ts-pattern";

import {
  achievementLevels,
  achievements,
  calendarEvents,
  certificates,
  chapters,
  courseLearningStates,
  courses,
  groupCourses,
  groups,
  groupUsers,
  lessons,
  liveTrainingLinks,
  liveTrainingMembers,
  liveTrainings,
  settings,
  studentChapterProgress,
  studentCourses,
  studentLessonProgress,
  tenants,
  todoTasks,
  userAchievementLevels,
  userAchievementProgress,
  userGamificationProfiles,
  users,
} from "../storage/schema";
import { PROGRESS_STATUSES } from "../utils/types/progress.type";

import {
  DASHBOARD_SEED_ADMIN_TODOS,
  DASHBOARD_SEED_ADMIN_XP,
  DASHBOARD_SEED_ASSIGNMENTS,
  DASHBOARD_SEED_CERTIFICATE_CHANCE,
  DASHBOARD_SEED_EMAIL_PREFIX,
  DASHBOARD_SEED_EXPIRING_CERTIFICATE_DAYS,
  DASHBOARD_SEED_GROUPS,
  DASHBOARD_SEED_LEARNER_COUNT,
  DASHBOARD_SEED_LEARNER_OUTCOMES,
  DASHBOARD_SEED_LIVE_TRAININGS,
  DASHBOARD_SEED_LIVE_UID_PREFIX,
  DASHBOARD_SEED_MIN_COURSES,
  DASHBOARD_SEED_RANDOM_SEED,
  DASHBOARD_SEED_STUDENT_COURSES,
  DASHBOARD_SEED_STUDENT_EARNED_LEVELS,
  DASHBOARD_SEED_STUDENT_GROUP_KEYS,
  DASHBOARD_SEED_STUDENT_TODOS,
  DASHBOARD_SEED_STUDENT_XP,
} from "./dashboard-seed-data";
import { localizedText } from "./reports-seed.utils";
import {
  addEmailSuffix,
  assignSystemRoleToUser,
  getSeedTenantOrigins,
  getTenantEmailSuffix,
} from "./seed-helpers";
import { attachSeededLearningToCourseVersions } from "./seed-learner-runs";

import type { DashboardSeedCourse } from "./seed.types";
import type { DatabasePg, UUIDType } from "../common";

dotenv.config({ path: "./.env" });

const connectionString = process.env.MIGRATOR_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("MIGRATOR_DATABASE_URL or DATABASE_URL not found on .env");
}

const sqlConnect = postgres(connectionString);
const db = drizzle(sqlConnect) as DatabasePg;

type TenantContext = {
  tenantId: UUIDType;
  adminId: UUIDType;
  studentId: UUIDType;
  courses: DashboardSeedCourse[];
};

/**
 * Fills the home dashboard with varied demo data on top of `pnpm db:seed`: groups with
 * mandatory courses and spread-out due dates, learners at every stage, certificates, live
 * trainings, to-do tasks and gamification. It signs in as nobody; log in as
 * student@example.com or admin@example.com to see it. Running it again replaces only what it
 * created before (and the main student's and admin's own dashboard data), dated from today.
 */
async function seedDashboard() {
  faker.seed(DASHBOARD_SEED_RANDOM_SEED);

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
  const adminId = await findUserId(tenant.id, addEmailSuffix("admin@example.com", emailSuffix));
  const studentId = await findUserId(tenant.id, addEmailSuffix("student@example.com", emailSuffix));
  if (!adminId || !studentId) {
    console.log(`⏭️  ${origin}: admin@example.com or student@example.com missing`);
    return;
  }

  const seedCourses = await findSeedCourses(tenant.id);
  if (seedCourses.length < DASHBOARD_SEED_MIN_COURSES) {
    console.log(
      `⏭️  ${origin}: needs ${DASHBOARD_SEED_MIN_COURSES} published courses with lessons`,
    );
    return;
  }

  const context: TenantContext = { tenantId: tenant.id, adminId, studentId, courses: seedCourses };
  const learnerIds = await findOrCreateLearners(tenant.id, emailSuffix);

  await clearPreviousRun(context, learnerIds);
  await enableDashboardFeatures(tenant.id);

  const groupIds = await createGroups(context, learnerIds);
  await assignGroupCourses(context, groupIds);
  await enrollLearners(context, groupIds);
  await enrollMainStudent(context, groupIds);
  await createLiveTrainings(context);
  await createTodoTasks(tenant.id, studentId, DASHBOARD_SEED_STUDENT_TODOS);
  await createTodoTasks(tenant.id, adminId, DASHBOARD_SEED_ADMIN_TODOS);
  await createGamification(tenant.id, studentId, DASHBOARD_SEED_STUDENT_XP, true);
  await createGamification(tenant.id, adminId, DASHBOARD_SEED_ADMIN_XP, false);
  await attachSeededLearningToCourseVersions(db, tenant.id);

  console.log(
    `✅ ${origin}: ${learnerIds.length} learners in ${DASHBOARD_SEED_GROUPS.length} groups, ` +
      `${DASHBOARD_SEED_ASSIGNMENTS.length} mandatory courses, ` +
      `${DASHBOARD_SEED_LIVE_TRAININGS.length} live trainings, dashboard data for student and admin`,
  );
}

/** Course indexes wrap around, so the seed works with however many courses the tenant has. */
function getCourse(context: TenantContext, courseIndex: number) {
  return context.courses[courseIndex % context.courses.length];
}

async function findUserId(tenantId: UUIDType, email: string) {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.tenantId, tenantId), eq(users.email, email)));
  return user?.id ?? null;
}

async function findSeedCourses(tenantId: UUIDType): Promise<DashboardSeedCourse[]> {
  const courseRows = await db
    .select({ id: courses.id })
    .from(courses)
    .where(
      and(
        eq(courses.tenantId, tenantId),
        eq(courses.isArchived, false),
        ne(courses.status, COURSE_STATUSES.DRAFT),
        gt(courses.chapterCount, 0),
      ),
    )
    .orderBy(asc(courses.createdAt), asc(courses.id));

  const lessonRows = await db
    .select({ id: lessons.id, chapterId: chapters.id, courseId: chapters.courseId })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .where(
      inArray(
        chapters.courseId,
        courseRows.map(({ id }) => id),
      ),
    )
    .orderBy(asc(chapters.displayOrder), asc(lessons.displayOrder));

  return courseRows
    .map(({ id }) => {
      const courseLessons = lessonRows
        .filter((lesson) => lesson.courseId === id)
        .map((lesson) => ({ id: lesson.id, chapterId: lesson.chapterId }));
      const chapterLessonCounts = new Map<UUIDType, number>();
      for (const lesson of courseLessons) {
        chapterLessonCounts.set(
          lesson.chapterId,
          (chapterLessonCounts.get(lesson.chapterId) ?? 0) + 1,
        );
      }
      return { id, lessons: courseLessons, chapterLessonCounts };
    })
    .filter((course) => course.lessons.length > 0);
}

async function findOrCreateLearners(tenantId: UUIDType, emailSuffix: string) {
  const learnerIds: UUIDType[] = [];

  for (let index = 1; index <= DASHBOARD_SEED_LEARNER_COUNT; index++) {
    const email = addEmailSuffix(`${DASHBOARD_SEED_EMAIL_PREFIX}${index}@example.com`, emailSuffix);
    const existingId = await findUserId(tenantId, email);
    if (existingId) {
      learnerIds.push(existingId);
      continue;
    }

    const [learner] = await db
      .insert(users)
      .values({
        email,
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

/** Removes the demo groups and everything the previous run gave the demo users. */
async function clearPreviousRun(context: TenantContext, learnerIds: UUIDType[]) {
  const { tenantId, adminId, studentId } = context;
  const learnerAndStudentIds = [...learnerIds, studentId, adminId];
  const groupNames = DASHBOARD_SEED_GROUPS.map(({ name }) => name);

  const previousGroups = await db
    .select({ id: groups.id })
    .from(groups)
    .where(
      and(eq(groups.tenantId, tenantId), inArray(sql<string>`${groups.name}->>'en'`, groupNames)),
    );
  const previousGroupIds = previousGroups.map(({ id }) => id);

  if (previousGroupIds.length) {
    const dueDateEvents = await db
      .select({ id: groupCourses.calendarEventId })
      .from(groupCourses)
      .where(inArray(groupCourses.groupId, previousGroupIds));
    const dueDateEventIds = dueDateEvents.flatMap(({ id }) => (id ? [id] : []));

    await db
      .update(studentCourses)
      .set({ enrolledByGroupId: null })
      .where(inArray(studentCourses.enrolledByGroupId, previousGroupIds));
    await db.delete(groups).where(inArray(groups.id, previousGroupIds));
    if (dueDateEventIds.length) {
      await db.delete(calendarEvents).where(inArray(calendarEvents.id, dueDateEventIds));
    }
  }

  await db
    .delete(studentLessonProgress)
    .where(inArray(studentLessonProgress.studentId, learnerAndStudentIds));
  await db
    .delete(studentChapterProgress)
    .where(inArray(studentChapterProgress.studentId, learnerAndStudentIds));
  await db
    .delete(courseLearningStates)
    .where(inArray(courseLearningStates.studentId, learnerAndStudentIds));
  await db.delete(certificates).where(inArray(certificates.userId, learnerAndStudentIds));
  await db.delete(studentCourses).where(inArray(studentCourses.studentId, learnerAndStudentIds));

  await db
    .delete(calendarEvents)
    .where(
      and(
        eq(calendarEvents.tenantId, tenantId),
        like(calendarEvents.uid, `${DASHBOARD_SEED_LIVE_UID_PREFIX}%`),
      ),
    );

  await db.delete(todoTasks).where(inArray(todoTasks.userId, [studentId, adminId]));
  await db
    .delete(userAchievementLevels)
    .where(inArray(userAchievementLevels.userId, [studentId, adminId]));
  await db
    .delete(userAchievementProgress)
    .where(inArray(userAchievementProgress.userId, [studentId, adminId]));
  await db
    .delete(userGamificationProfiles)
    .where(inArray(userGamificationProfiles.userId, [studentId, adminId]));
}

async function enableDashboardFeatures(tenantId: UUIDType) {
  await db
    .update(settings)
    .set({
      settings: sql`${settings.settings} || jsonb_build_object('gamificationEnabled', true, 'liveTrainingEnabled', true, 'calendarEnabled', true)`,
    })
    .where(and(eq(settings.tenantId, tenantId), sql`${settings.userId} IS NULL`));
}

async function createGroups(context: TenantContext, learnerIds: UUIDType[]) {
  const { tenantId, studentId, adminId } = context;
  const groupIds = new Map<string, UUIDType>();

  for (const [groupIndex, group] of DASHBOARD_SEED_GROUPS.entries()) {
    const [createdGroup] = await db
      .insert(groups)
      .values({ name: localizedText(group.name), tenantId })
      .returning({ id: groups.id });
    groupIds.set(group.key, createdGroup.id);

    const memberIds = Array.from(
      { length: group.memberCount },
      (_, memberIndex) => learnerIds[(groupIndex * 6 + memberIndex) % learnerIds.length],
    );
    if (DASHBOARD_SEED_STUDENT_GROUP_KEYS.includes(group.key)) memberIds.push(studentId, adminId);

    await db
      .insert(groupUsers)
      .values(memberIds.map((userId) => ({ userId, groupId: createdGroup.id, tenantId })))
      .onConflictDoNothing();
  }

  return groupIds;
}

function getGroupId(groupIds: Map<string, UUIDType>, groupKey: string) {
  const groupId = groupIds.get(groupKey);
  if (!groupId) throw new Error(`Unknown dashboard seed group: ${groupKey}`);
  return groupId;
}

async function assignGroupCourses(context: TenantContext, groupIds: Map<string, UUIDType>) {
  const { tenantId, adminId } = context;

  for (const assignment of DASHBOARD_SEED_ASSIGNMENTS) {
    const groupId = getGroupId(groupIds, assignment.groupKey);
    const courseId = getCourse(context, assignment.courseIndex).id;
    const dueDate = getDueDate(assignment.dueInDays);

    const calendarEventId = dueDate
      ? await createDueDateCalendarEvent(tenantId, courseId, groupId, dueDate)
      : null;

    await db
      .insert(groupCourses)
      .values({
        tenantId,
        groupId,
        courseId,
        isMandatory: true,
        dueDate,
        calendarEventId,
        enrolledBy: adminId,
      })
      .onConflictDoNothing();
  }
}

function getDueDate(dueInDays: number | null) {
  if (dueInDays === null) return null;

  const dueDate = addDays(new Date(), dueInDays);
  dueDate.setUTCHours(12, 0, 0, 0);
  return dueDate;
}

/** Mirrors the calendar event the course due-date outbox handler creates. */
async function createDueDateCalendarEvent(
  tenantId: UUIDType,
  courseId: UUIDType,
  groupId: UUIDType,
  dueDate: Date,
) {
  const startsAt = new Date(dueDate);
  startsAt.setUTCHours(0, 0, 0, 0);

  const [event] = await db
    .insert(calendarEvents)
    .values({
      tenantId,
      uid: `course-due-date:${courseId}:${groupId}`,
      status: CALENDAR_EVENT_STATUSES.SCHEDULED,
      title: sql`(SELECT ${courses.title} FROM ${courses} WHERE ${courses.id} = ${courseId})`,
      startsAt: startsAt.toISOString(),
      endsAt: addDays(startsAt, 1).toISOString(),
      allDay: true,
      timezone: "UTC",
    })
    .onConflictDoUpdate({
      target: [calendarEvents.tenantId, calendarEvents.uid],
      set: {
        startsAt: startsAt.toISOString(),
        endsAt: addDays(startsAt, 1).toISOString(),
        deletedAt: null,
      },
    })
    .returning({ id: calendarEvents.id });

  return event.id;
}

function pickLearnerProgress() {
  const roll = faker.number.float({ min: 0, max: 1 });
  if (roll < DASHBOARD_SEED_LEARNER_OUTCOMES.completed) return 1;
  if (
    roll <
    DASHBOARD_SEED_LEARNER_OUTCOMES.completed + DASHBOARD_SEED_LEARNER_OUTCOMES.inProgress
  ) {
    return faker.number.float({ min: 0.1, max: 0.9 });
  }
  return 0;
}

async function enrollLearners(context: TenantContext, groupIds: Map<string, UUIDType>) {
  const { tenantId, studentId, adminId } = context;

  for (const assignment of DASHBOARD_SEED_ASSIGNMENTS) {
    const groupId = getGroupId(groupIds, assignment.groupKey);
    const course = getCourse(context, assignment.courseIndex);
    const members = await db
      .select({ userId: groupUsers.userId })
      .from(groupUsers)
      .where(eq(groupUsers.groupId, groupId));

    for (const { userId } of members) {
      if (userId === studentId || userId === adminId) continue;

      await enrollWithProgress({
        tenantId,
        learnerId: userId,
        course,
        groupId,
        progress: pickLearnerProgress(),
        lastOpenedAt: faker.date.recent({ days: 20 }),
        certificateExpiresAt: null,
        withCertificate: faker.datatype.boolean(DASHBOARD_SEED_CERTIFICATE_CHANCE),
      });
    }
  }
}

/** The main student and the admin get the same personal courses, so both dashboards show them. */
async function enrollMainStudent(context: TenantContext, groupIds: Map<string, UUIDType>) {
  for (const learnerId of [context.studentId, context.adminId]) {
    await enrollPersonalCourses(context, groupIds, learnerId);
  }
}

async function enrollPersonalCourses(
  context: TenantContext,
  groupIds: Map<string, UUIDType>,
  learnerId: UUIDType,
) {
  const { tenantId } = context;
  const completedCourses = DASHBOARD_SEED_STUDENT_COURSES.filter(({ progress }) => progress >= 1);
  const mostRecentCompleted = [...completedCourses].sort(
    (first, second) => first.lastOpenedDaysAgo - second.lastOpenedDaysAgo,
  )[0];

  for (const personalCourse of DASHBOARD_SEED_STUDENT_COURSES) {
    const certificateExpiresAt =
      personalCourse === mostRecentCompleted
        ? addDays(new Date(), DASHBOARD_SEED_EXPIRING_CERTIFICATE_DAYS)
        : null;

    await enrollWithProgress({
      tenantId,
      learnerId,
      course: getCourse(context, personalCourse.courseIndex),
      groupId: personalCourse.groupKey ? getGroupId(groupIds, personalCourse.groupKey) : null,
      progress: personalCourse.progress,
      lastOpenedAt: subDays(new Date(), personalCourse.lastOpenedDaysAgo),
      certificateExpiresAt,
      withCertificate: true,
    });
  }
}

function toCourseProgress(progress: number) {
  return match(progress)
    .when(
      (value) => value >= 1,
      () => PROGRESS_STATUSES.COMPLETED,
    )
    .when(
      (value) => value <= 0,
      () => PROGRESS_STATUSES.NOT_STARTED,
    )
    .otherwise(() => PROGRESS_STATUSES.IN_PROGRESS);
}

async function enrollWithProgress({
  tenantId,
  learnerId,
  course,
  groupId,
  progress,
  lastOpenedAt,
  certificateExpiresAt,
  withCertificate,
}: {
  tenantId: UUIDType;
  learnerId: UUIDType;
  course: DashboardSeedCourse;
  groupId: UUIDType | null;
  progress: number;
  lastOpenedAt: Date;
  certificateExpiresAt: Date | null;
  withCertificate: boolean;
}) {
  const courseProgress = toCourseProgress(progress);
  const isCompleted = courseProgress === PROGRESS_STATUSES.COMPLETED;
  const isStarted = courseProgress !== PROGRESS_STATUSES.NOT_STARTED;
  const completedLessonCount = isCompleted
    ? course.lessons.length
    : Math.min(
        course.lessons.length - 1,
        Math.max(isStarted ? 1 : 0, Math.round(progress * course.lessons.length)),
      );
  const completedLessons = course.lessons.slice(0, completedLessonCount);
  const enrolledAt = subDays(lastOpenedAt, faker.number.int({ min: 5, max: 60 }));
  const completedAt = isCompleted ? lastOpenedAt : null;

  const completedPerChapter = new Map<UUIDType, number>();
  for (const lesson of completedLessons) {
    completedPerChapter.set(lesson.chapterId, (completedPerChapter.get(lesson.chapterId) ?? 0) + 1);
  }
  const finishedChapterIds = [...completedPerChapter].flatMap(([chapterId, count]) =>
    count >= (course.chapterLessonCounts.get(chapterId) ?? 0) ? [chapterId] : [],
  );

  const [enrollment] = await db
    .insert(studentCourses)
    .values({
      tenantId,
      studentId: learnerId,
      courseId: course.id,
      enrolledByGroupId: groupId,
      status: COURSE_ENROLLMENT.ENROLLED,
      progress: courseProgress,
      finishedChapterCount: finishedChapterIds.length,
      enrolledAt: enrolledAt.toISOString(),
      completedAt: completedAt?.toISOString() ?? null,
      lastOpenedAt: isStarted ? lastOpenedAt.toISOString() : null,
    })
    .onConflictDoNothing()
    .returning({ id: studentCourses.id });
  if (!enrollment) return;

  if (completedLessons.length) {
    await db.insert(studentLessonProgress).values(
      completedLessons.map((lesson) => ({
        tenantId,
        studentId: learnerId,
        lessonId: lesson.id,
        chapterId: lesson.chapterId,
        isStarted: true,
        completedAt: faker.date.between({ from: enrolledAt, to: lastOpenedAt }).toISOString(),
      })),
    );

    await db.insert(studentChapterProgress).values(
      [...completedPerChapter].map(([chapterId, count]) => ({
        tenantId,
        studentId: learnerId,
        courseId: course.id,
        chapterId,
        completedLessonCount: count,
        completedAt: finishedChapterIds.includes(chapterId) ? lastOpenedAt.toISOString() : null,
      })),
    );
  }

  if (completedAt && withCertificate) {
    await db.insert(certificates).values({
      tenantId,
      userId: learnerId,
      courseId: course.id,
      status: CERTIFICATE_STATUSES.ACTIVE,
      issuedAt: completedAt.toISOString(),
      expiresAt: certificateExpiresAt?.toISOString() ?? null,
    });
  }
}

async function createLiveTrainings(context: TenantContext) {
  const { tenantId, adminId } = context;
  const now = new Date();

  for (const [index, training] of DASHBOARD_SEED_LIVE_TRAININGS.entries()) {
    const startsAt = addDays(now, training.dayOffset);
    startsAt.setUTCHours(training.startHourUtc, 0, 0, 0);
    const endsAt = addMinutes(startsAt, training.durationMinutes);

    const [event] = await db
      .insert(calendarEvents)
      .values({
        tenantId,
        uid: `${DASHBOARD_SEED_LIVE_UID_PREFIX}${index}`,
        status: CALENDAR_EVENT_STATUSES.SCHEDULED,
        title: localizedText(training.title),
        description: localizedText(training.description),
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        timezone: "Europe/Warsaw",
        location: training.location,
        organizerUserId: adminId,
      })
      .returning({ id: calendarEvents.id });

    const [liveTraining] = await db
      .insert(liveTrainings)
      .values({
        tenantId,
        calendarEventId: event.id,
        authorId: adminId,
        deliveryType: training.deliveryType,
        visibilityScope: LIVE_TRAINING_VISIBILITY_SCOPES.ALL,
        status: endsAt < now ? LIVE_TRAINING_STATUSES.ENDED : LIVE_TRAINING_STATUSES.SCHEDULED,
      })
      .returning({ id: liveTrainings.id });

    await db.insert(liveTrainingMembers).values({
      tenantId,
      liveTrainingId: liveTraining.id,
      userId: adminId,
      role: LIVE_TRAINING_MEMBER_ROLES.HOST,
      displayOrder: 0,
    });

    await db.insert(liveTrainingLinks).values({
      tenantId,
      liveTrainingId: liveTraining.id,
      entityId: getCourse(context, index).id,
    });
  }
}

async function createTodoTasks(
  tenantId: UUIDType,
  userId: UUIDType,
  tasks: Array<{ title: string; isDone: boolean }>,
) {
  await db.insert(todoTasks).values(
    tasks.map((task, position) => ({
      tenantId,
      userId,
      title: task.title,
      position,
      completedAt: task.isDone ? subDays(new Date(), position).toISOString() : null,
    })),
  );
}

/**
 * Achievements are created when the API starts, so earned levels and progress are only added
 * when they exist. XP and level are always set.
 */
async function createGamification(
  tenantId: UUIDType,
  userId: UUIDType,
  xp: { lifetime: number; spendable: number },
  withAchievements: boolean,
) {
  await db.insert(userGamificationProfiles).values({
    tenantId,
    userId,
    lifetimeXp: xp.lifetime,
    spendableXp: xp.spendable,
    level: Math.floor(Math.sqrt(xp.lifetime / 100)) + 1,
  });

  if (!withAchievements) return;

  const enabledAchievements = await db
    .select({ id: achievements.id })
    .from(achievements)
    .where(and(eq(achievements.tenantId, tenantId), eq(achievements.isEnabled, true)));
  if (!enabledAchievements.length) {
    console.log("ℹ️  No achievements yet: start the API once, then run this seed again for badges");
    return;
  }

  const levels = await db
    .select({
      id: achievementLevels.id,
      achievementId: achievementLevels.achievementId,
      level: achievementLevels.level,
      threshold: achievementLevels.threshold,
    })
    .from(achievementLevels)
    .where(
      and(
        eq(achievementLevels.tenantId, tenantId),
        or(eq(achievementLevels.level, 1), eq(achievementLevels.level, 2)),
      ),
    )
    .orderBy(asc(achievementLevels.level), asc(achievementLevels.threshold));

  const earnedLevels = levels.slice(0, DASHBOARD_SEED_STUDENT_EARNED_LEVELS);
  for (const [index, earnedLevel] of earnedLevels.entries()) {
    const earnedAt = subDays(new Date(), index * 4 + 1).toISOString();
    await db.insert(userAchievementLevels).values({
      tenantId,
      userId,
      achievementLevelId: earnedLevel.id,
      createdAt: earnedAt,
      updatedAt: earnedAt,
    });
  }

  await db.insert(userAchievementProgress).values(
    enabledAchievements.map(({ id }) => {
      const reachedThresholds = earnedLevels
        .filter((earnedLevel) => earnedLevel.achievementId === id)
        .map(({ threshold }) => threshold);
      const reached = reachedThresholds.length ? Math.max(...reachedThresholds) : 0;
      return {
        tenantId,
        userId,
        achievementId: id,
        value: reached + faker.number.int({ min: 0, max: 4 }),
      };
    }),
  );
}

seedDashboard()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seeding dashboard data failed:", error);
    process.exit(1);
  });
