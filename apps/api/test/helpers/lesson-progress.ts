import { COURSE_STATUSES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import request from "supertest";

import {
  activityLogs,
  aiMentorStudentLessonProgress,
  courses,
  outboxEvents,
  studentChapterProgress,
  studentCourses,
  studentLessonProgress,
} from "src/storage/schema";
import { StudentLessonProgressService } from "src/studentLessonProgress/studentLessonProgress.service";

import { createCourseStudentModeFactory } from "../factory/course-student-mode.factory";
import { createStudentLessonProgressFactory } from "../factory/student-lesson-progress.factory";

import { LESSON_TABLES, createLessonHelpers } from "./lesson";
import { waitForOutbox } from "./wait-for-outbox";

import type { SignedInUser } from "./course-enrollment";
import type { truncateTables } from "./test-helpers";
import type { INestApplication } from "@nestjs/common";
import type { LessonTypes } from "@repo/shared";
import type { ActivityLogActionType } from "src/activity-logs/types";
import type { DatabasePg, UUIDType } from "src/common";
import type { CourseTest } from "test/factory/course.factory";
import type { StudentLessonProgressTest } from "test/factory/student-lesson-progress.factory";

export const LESSON_PROGRESS_TABLES: Parameters<typeof truncateTables>[1] = [
  "activity_logs",
  "ai_mentor_student_lesson_progress",
  "course_learning_states",
  ...LESSON_TABLES,
];

type RunInTenant = <T>(fn: () => Promise<T>) => Promise<T>;

/**
 * Seeds courses for learners and reads back every layer of their progress: lesson rows,
 * chapter rows, the course enrollment and the progress events waiting in the outbox.
 */
export const createLessonProgressHelpers = ({
  app,
  db,
  dbAdmin,
  tenantId,
  runInTenant,
}: {
  app: INestApplication;
  db: DatabasePg;
  dbAdmin: DatabasePg;
  tenantId: UUIDType;
  runInTenant: RunInTenant;
}) => {
  const lessonHelpers = createLessonHelpers({ app, db, runInTenant });
  const studentLessonProgressService = app.get(StudentLessonProgressService);

  /** A published course whose chapters hold the given lesson types, in order. */
  const arrangePublishedCourse = async (
    chapterLessonTypes: LessonTypes[][],
    courseOverrides: Partial<CourseTest> = {},
  ) => {
    const author = await lessonHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

    return lessonHelpers.arrangeCourseWithContent({
      authorId: author.id,
      contentShape: chapterLessonTypes.map((lessonTypes) => ({ lessonTypes })),
      course: {
        status: COURSE_STATUSES.PUBLISHED,
        chapterCount: chapterLessonTypes.length,
        ...courseOverrides,
      },
    });
  };

  const arrangeEnrolledStudent = async (courseId: UUIDType) => {
    const student = await lessonHelpers.arrangeSignedInStudent();
    await lessonHelpers.arrangeEnrollment(student.user.id, courseId);

    return student;
  };

  /** Learning mode without an enrollment, as left behind before enrollments were created with it. */
  const arrangeLearningModeWithoutEnrollment = (userId: UUIDType, courseId: UUIDType) =>
    runInTenant(() => createCourseStudentModeFactory(db).create({ userId, courseId }));

  const arrangeLessonProgress = (progress: StudentLessonProgressTest) =>
    runInTenant(() => createStudentLessonProgressFactory(db).create(progress));

  const completeLessonOverHttp = (actor: SignedInUser, lessonId: UUIDType, expectedStatus = 201) =>
    request(app.getHttpServer())
      .post("/api/studentLessonProgress")
      .query({ id: lessonId, language: SUPPORTED_LANGUAGES.EN })
      .set("Cookie", actor.cookies)
      .expect(expectedStatus);

  const removeChapterOverHttp = (actor: SignedInUser, chapterId: UUIDType) =>
    request(app.getHttpServer())
      .delete("/api/chapter")
      .query({ chapterId })
      .set("Cookie", actor.cookies)
      .expect(200);

  const fetchCourseProgress = async (actor: SignedInUser, courseId: UUIDType) => {
    const response = await request(app.getHttpServer())
      .get("/api/course")
      .query({ id: courseId, language: SUPPORTED_LANGUAGES.EN })
      .set("Cookie", actor.cookies)
      .expect(200);
    const { isCompleted, progressPercentage, completedChapterCount, courseChapterCount } =
      response.body.data;

    return { isCompleted, progressPercentage, completedChapterCount, courseChapterCount };
  };

  /** An author adds a chapter to a course that learners may already have completed. */
  const arrangeChapterAddedToCourse = async (courseId: UUIDType, lessonTypes: LessonTypes[]) => {
    const chapter = await lessonHelpers.arrangeChapter(courseId, {
      displayOrder: 2,
      lessonCount: lessonTypes.length,
    });
    const lessons = [];

    for (const [lessonIndex, type] of lessonTypes.entries()) {
      lessons.push(
        await lessonHelpers.arrangeLesson(chapter.id, { type, displayOrder: lessonIndex + 1 }),
      );
    }

    await runInTenant(() =>
      db
        .update(courses)
        .set({ chapterCount: sql`${courses.chapterCount} + 1` })
        .where(eq(courses.id, courseId)),
    );

    return { chapter, lessons };
  };

  const removeLessonOverHttp = (actor: SignedInUser, lessonId: UUIDType) =>
    request(app.getHttpServer())
      .delete("/api/lesson")
      .query({ lessonId })
      .set("Cookie", actor.cookies)
      .expect(200);

  const findChapterProgress = (studentId: UUIDType, courseId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          chapterId: studentChapterProgress.chapterId,
          completedLessonCount: studentChapterProgress.completedLessonCount,
          completedAt: studentChapterProgress.completedAt,
          completedAsFreemium: studentChapterProgress.completedAsFreemium,
        })
        .from(studentChapterProgress)
        .where(
          and(
            eq(studentChapterProgress.studentId, studentId),
            eq(studentChapterProgress.courseId, courseId),
          ),
        ),
    );

  const findCourseEnrollmentProgress = (studentId: UUIDType, courseId: UUIDType) =>
    runInTenant(async () => {
      const [enrollment] = await db
        .select({
          status: studentCourses.status,
          progress: studentCourses.progress,
          completedAt: studentCourses.completedAt,
          finishedChapterCount: studentCourses.finishedChapterCount,
          courseCompletionMetadata: studentCourses.courseCompletionMetadata,
        })
        .from(studentCourses)
        .where(and(eq(studentCourses.studentId, studentId), eq(studentCourses.courseId, courseId)));

      return enrollment;
    });

  const findSingleLessonProgress = async (studentId: UUIDType, lessonId: UUIDType) => {
    const [lessonProgress] = await lessonHelpers.findLessonProgress(studentId, lessonId);

    return lessonProgress;
  };

  const findAiMentorProgress = (studentId: UUIDType, lessonId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          score: aiMentorStudentLessonProgress.score,
          passed: aiMentorStudentLessonProgress.passed,
        })
        .from(aiMentorStudentLessonProgress)
        .innerJoin(
          studentLessonProgress,
          eq(studentLessonProgress.id, aiMentorStudentLessonProgress.studentLessonProgressId),
        )
        .where(
          and(
            eq(studentLessonProgress.studentId, studentId),
            eq(studentLessonProgress.lessonId, lessonId),
          ),
        ),
    );

  /** How many events of each listed type wait in the outbox, so tests can assert exact counts. */
  const countOutboxEvents = async (eventTypes: readonly string[]) => {
    const events = await dbAdmin
      .select({ eventType: outboxEvents.eventType })
      .from(outboxEvents)
      .where(eq(outboxEvents.tenantId, tenantId));

    return Object.fromEntries(
      eventTypes.map((eventType) => [
        eventType,
        events.filter((event) => event.eventType === eventType).length,
      ]),
    );
  };

  const findOutboxPayloads = async (eventType: string) => {
    const events = await dbAdmin
      .select({ payload: outboxEvents.payload })
      .from(outboxEvents)
      .where(and(eq(outboxEvents.tenantId, tenantId), eq(outboxEvents.eventType, eventType)))
      .orderBy(outboxEvents.createdAt);

    return events.map(({ payload }) => payload);
  };

  const findActivityLogs = (actionType: ActivityLogActionType) =>
    runInTenant(() =>
      db
        .select({ resourceId: activityLogs.resourceId, actorId: activityLogs.actorId })
        .from(activityLogs)
        .where(eq(activityLogs.actionType, actionType)),
    );

  type CourseEnrollmentProgress = Awaited<ReturnType<typeof findCourseEnrollmentProgress>>;

  /** Progress recounts run in a queue worker after the outbox, so this polls until one lands. */
  const waitForCourseEnrollmentProgress = (
    studentId: UUIDType,
    courseId: UUIDType,
    isRecounted: (enrollmentProgress: CourseEnrollmentProgress) => boolean,
  ) => waitForOutbox(app, () => findCourseEnrollmentProgress(studentId, courseId), isRecounted);

  /** Activity logs are written by a queue worker, so this polls until the expected count appears. */
  const waitForActivityLogs = (actionType: ActivityLogActionType, expectedCount = 1) =>
    waitForOutbox(
      app,
      () => findActivityLogs(actionType),
      (logs) => logs.length >= expectedCount,
    );

  return {
    ...lessonHelpers,
    findActivityLogs,
    waitForActivityLogs,
    waitForCourseEnrollmentProgress,
    studentLessonProgressService,
    arrangePublishedCourse,
    arrangeEnrolledStudent,
    arrangeLearningModeWithoutEnrollment,
    arrangeLessonProgress,
    completeLessonOverHttp,
    removeLessonOverHttp,
    removeChapterOverHttp,
    fetchCourseProgress,
    arrangeChapterAddedToCourse,
    findChapterProgress,
    findCourseEnrollmentProgress,
    findSingleLessonProgress,
    findAiMentorProgress,
    countOutboxEvents,
    findOutboxPayloads,
  };
};
