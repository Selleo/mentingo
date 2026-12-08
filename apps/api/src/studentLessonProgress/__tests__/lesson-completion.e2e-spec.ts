import {
  COURSE_ENROLLMENT,
  LESSON_TYPES,
  PERMISSIONS,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { eq } from "drizzle-orm";

import { ACTIVITY_LOG_ACTION_TYPES } from "src/activity-logs/types";
import { FileService } from "src/file/file.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { chapters } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import {
  createCacheManagerMock,
  createFileServiceMock,
  requirePresent,
  resetCacheManagerMock,
  resetFileServiceMock,
} from "../../../test/helpers/lesson";
import {
  LESSON_PROGRESS_TABLES,
  createLessonProgressHelpers,
} from "../../../test/helpers/lesson-progress";
import { truncateTables } from "../../../test/helpers/test-helpers";

import {
  AI_MENTOR_JUDGEMENTS,
  COURSE_PROGRESS_CASES,
  MISSING_COMPLETION_EVIDENCE_CASES,
  PROGRESS_EVENT_TYPES,
  PROGRESS_EVENT_TYPE_LIST,
} from "./lesson-completion.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { LessonTypes } from "@repo/shared";
import type { DatabasePg } from "src/common";

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

describe("Lesson completion (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let helpers: ReturnType<typeof createLessonProgressHelpers>;

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      enableActivityLogs: true,
      customProviders: [
        { provide: FileService, useValue: fileServiceMock },
        { provide: "CACHE_MANAGER", useValue: cacheManagerMock },
      ],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    helpers = createLessonProgressHelpers({
      app,
      db,
      dbAdmin,
      tenantId: e2e.defaultTenantId,
      runInTenant,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, LESSON_PROGRESS_TABLES);
    resetFileServiceMock(fileServiceMock);
    resetCacheManagerMock(cacheManagerMock);
    await helpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, LESSON_PROGRESS_TABLES);
  });

  const arrangeEnrolledStudentInCourse = async (chapterLessonTypes: LessonTypes[][]) => {
    const { course, chapters: courseChapters } =
      await helpers.arrangePublishedCourse(chapterLessonTypes);
    const student = await helpers.arrangeEnrolledStudent(course.id);
    const [firstChapter] = courseChapters;
    const firstLesson = requirePresent(firstChapter?.lessons[0], "first lesson");

    return { course, courseChapters, student, firstLesson };
  };

  it.each(COURSE_PROGRESS_CASES)(
    "updates chapter and course progress when $situation",
    async ({ chapterLessonTypes, expectedChapters, expectedCourse, expectedEventCounts }) => {
      const { course, student, firstLesson } =
        await arrangeEnrolledStudentInCourse(chapterLessonTypes);

      await helpers.completeLessonOverHttp(student, firstLesson.id);

      const chapterProgress = await helpers.findChapterProgress(student.user.id, course.id);
      expect(
        chapterProgress.map(({ completedLessonCount, completedAt }) => ({
          completedLessonCount,
          isCompleted: completedAt !== null,
        })),
      ).toEqual(expectedChapters);
      expect(await helpers.findCourseEnrollmentProgress(student.user.id, course.id)).toMatchObject(
        expectedCourse,
      );
      expect(await helpers.countOutboxEvents(PROGRESS_EVENT_TYPE_LIST)).toEqual(
        expectedEventCounts,
      );
    },
  );

  it("stamps a completed course with the completion time and language", async () => {
    const { course, student, firstLesson } = await arrangeEnrolledStudentInCourse([
      [LESSON_TYPES.CONTENT],
    ]);

    await helpers.completeLessonOverHttp(student, firstLesson.id);

    expect(await helpers.findCourseEnrollmentProgress(student.user.id, course.id)).toMatchObject({
      completedAt: expect.any(String),
      courseCompletionMetadata: { completed_language: SUPPORTED_LANGUAGES.EN },
    });
  });

  it("does not repeat completion events when a completed lesson is completed again", async () => {
    const { student, firstLesson } = await arrangeEnrolledStudentInCourse([[LESSON_TYPES.CONTENT]]);

    await helpers.completeLessonOverHttp(student, firstLesson.id);
    await helpers.completeLessonOverHttp(student, firstLesson.id);

    expect(await helpers.countOutboxEvents(PROGRESS_EVENT_TYPE_LIST)).toEqual({
      [PROGRESS_EVENT_TYPES.LESSON_COMPLETED]: 1,
      [PROGRESS_EVENT_TYPES.CHAPTER_FINISHED]: 1,
      [PROGRESS_EVENT_TYPES.COURSE_COMPLETED]: 1,
      [PROGRESS_EVENT_TYPES.COURSE_FINISHED]: 1,
    });
  });

  it("logs a finished chapter once when its lesson is completed again", async () => {
    const { courseChapters, student, firstLesson } = await arrangeEnrolledStudentInCourse([
      [LESSON_TYPES.CONTENT],
    ]);

    await helpers.completeLessonOverHttp(student, firstLesson.id);
    await helpers.completeLessonOverHttp(student, firstLesson.id);

    expect(await helpers.waitForActivityLogs(ACTIVITY_LOG_ACTION_TYPES.COMPLETE_CHAPTER)).toEqual([
      { resourceId: courseChapters[0].chapter.id, actorId: student.user.id },
    ]);
  });

  it("records no progress for an unenrolled learner in a freemium chapter", async () => {
    const { course, chapters: courseChapters } = await helpers.arrangePublishedCourse([
      [LESSON_TYPES.CONTENT],
    ]);
    const [{ chapter, lessons }] = courseChapters;
    await runInTenant(() =>
      db.update(chapters).set({ isFreemium: true }).where(eq(chapters.id, chapter.id)),
    );
    const student = await helpers.arrangeSignedInStudent();

    await helpers.completeLessonOverHttp(student, lessons[0].id);

    expect(await helpers.findLearnerFootprint(student.user.id)).toEqual({
      lessonProgress: [],
      enrollments: [],
      learningModes: [],
    });
    expect(await helpers.findChapterProgress(student.user.id, course.id)).toEqual([]);
  });

  it("enrolls a learner in learning mode who has no enrollment yet", async () => {
    const { course, chapters: courseChapters } = await helpers.arrangePublishedCourse([
      [LESSON_TYPES.CONTENT],
    ]);
    const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    await helpers.arrangeLearningModeWithoutEnrollment(admin.user.id, course.id);
    const lessonId = courseChapters[0].lessons[0].id;

    await helpers.completeLessonOverHttp(admin, lessonId);

    expect(await helpers.findCourseEnrollmentProgress(admin.user.id, course.id)).toMatchObject({
      status: COURSE_ENROLLMENT.ENROLLED,
    });
    expect(await helpers.findSingleLessonProgress(admin.user.id, lessonId)).toMatchObject({
      completedAt: expect.any(String),
    });
  });

  it.each(MISSING_COMPLETION_EVIDENCE_CASES)(
    "refuses to complete a $lessonType lesson without its result",
    async ({ lessonType, expectedMessage }) => {
      const { student, firstLesson } = await arrangeEnrolledStudentInCourse([[lessonType]]);

      const response = await helpers.completeLessonOverHttp(student, firstLesson.id, 400);

      expect(response.body).toMatchObject({ message: expectedMessage });
      expect(await helpers.findLessonProgress(student.user.id, firstLesson.id)).toEqual([]);
    },
  );

  it("names the learner as the actor when the caller passes none", async () => {
    const { student, firstLesson } = await arrangeEnrolledStudentInCourse([[LESSON_TYPES.CONTENT]]);

    await runInTenant(() =>
      helpers.studentLessonProgressService.markLessonAsCompleted({
        id: firstLesson.id,
        studentId: student.user.id,
        userPermissions: [PERMISSIONS.LEARNING_PROGRESS_UPDATE],
        language: SUPPORTED_LANGUAGES.EN,
      }),
    );

    expect(await helpers.findOutboxPayloads(PROGRESS_EVENT_TYPES.LESSON_COMPLETED)).toEqual([
      {
        lessonCompletionData: expect.objectContaining({
          actor: {
            userId: student.user.id,
            email: student.user.email,
            tenantId: student.user.tenantId,
            roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
            permissions: expect.arrayContaining([PERMISSIONS.LEARNING_PROGRESS_UPDATE]),
          },
        }),
      },
    ]);
  });

  it("keeps one AI mentor result per lesson and completes the lesson once it passes", async () => {
    const { student, firstLesson } = await arrangeEnrolledStudentInCourse([
      [LESSON_TYPES.AI_MENTOR],
    ]);
    const submitJudgement = (
      judgement: (typeof AI_MENTOR_JUDGEMENTS)[keyof typeof AI_MENTOR_JUDGEMENTS],
    ) =>
      runInTenant(() =>
        helpers.studentLessonProgressService.markLessonAsCompleted({
          id: firstLesson.id,
          studentId: student.user.id,
          userPermissions: [PERMISSIONS.LEARNING_PROGRESS_UPDATE],
          language: SUPPORTED_LANGUAGES.EN,
          aiMentorLessonData: { ...judgement, criteria: [], blockingErrors: [] },
        }),
      );

    await submitJudgement(AI_MENTOR_JUDGEMENTS.FAILED);

    expect(await helpers.findSingleLessonProgress(student.user.id, firstLesson.id)).toMatchObject({
      completedAt: null,
    });
    expect(await helpers.findAiMentorProgress(student.user.id, firstLesson.id)).toEqual([
      { score: AI_MENTOR_JUDGEMENTS.FAILED.score, passed: false },
    ]);

    await submitJudgement(AI_MENTOR_JUDGEMENTS.PASSED);

    expect(await helpers.findSingleLessonProgress(student.user.id, firstLesson.id)).toMatchObject({
      completedAt: expect.any(String),
    });
    expect(await helpers.findAiMentorProgress(student.user.id, firstLesson.id)).toEqual([
      { score: AI_MENTOR_JUDGEMENTS.PASSED.score, passed: true },
    ]);
  });
});
