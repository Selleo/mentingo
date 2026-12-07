import {
  COURSE_PROGRESS_STATUSES,
  LESSON_TYPES,
  PERMISSIONS,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { match } from "ts-pattern";

import { FileService } from "src/file/file.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { CourseProgressRecountService } from "src/studentLessonProgress/services/course-progress-recount.service";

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

import { PROGRESS_EVENT_TYPES } from "./lesson-completion.scenarios";
import {
  LEARNER_LESSON_STATES,
  LESSON_PROGRESS_CHANGED_EVENT_TYPE,
  LESSON_REOPENING_CASES,
  LESSON_START_CASES,
} from "./lesson-progress-changes.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { LessonTypes } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

const LEARNER_PERMISSIONS = [PERMISSIONS.LEARNING_PROGRESS_UPDATE];

const isCourseCompleted = (enrollmentProgress?: { progress: string | null }) =>
  enrollmentProgress?.progress === COURSE_PROGRESS_STATUSES.COMPLETED;

describe("Lesson progress changes (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let helpers: ReturnType<typeof createLessonProgressHelpers>;

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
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
    const firstLesson = requirePresent(courseChapters[0]?.lessons[0], "first lesson");

    return { course, courseChapters, student, firstLesson };
  };

  const startLesson = (studentId: UUIDType, lessonId: UUIDType) =>
    runInTenant(() =>
      helpers.studentLessonProgressService.markLessonAsStarted(
        lessonId,
        studentId,
        LEARNER_PERMISSIONS,
      ),
    );

  const reopenLesson = (studentId: UUIDType, lessonId: UUIDType, resetStarted: boolean) =>
    runInTenant(() =>
      helpers.studentLessonProgressService.markLessonAsIncomplete({
        id: lessonId,
        studentId,
        userPermissions: LEARNER_PERMISSIONS,
        resetStarted,
      }),
    );

  const arrangeLessonState = (
    student: SignedInUser,
    lessonId: UUIDType,
    lessonState: (typeof LEARNER_LESSON_STATES)[keyof typeof LEARNER_LESSON_STATES],
  ) =>
    match(lessonState)
      .with(LEARNER_LESSON_STATES.NOT_STARTED, async () => undefined)
      .with(LEARNER_LESSON_STATES.STARTED, () => startLesson(student.user.id, lessonId))
      .with(LEARNER_LESSON_STATES.COMPLETED, async () => {
        await startLesson(student.user.id, lessonId);
        await helpers.completeLessonOverHttp(student, lessonId);
      })
      .exhaustive();

  describe("reopening a lesson", () => {
    it.each(LESSON_REOPENING_CASES)(
      "answers $expectedMessageKey for a $lessonState lesson when resetStarted is $resetStarted",
      async ({
        lessonState,
        resetStarted,
        expectedMessageKey,
        expectedLessonProgress,
        expectedChangedEventCount,
      }) => {
        const { student, firstLesson } = await arrangeEnrolledStudentInCourse([
          [LESSON_TYPES.CONTENT],
        ]);
        await arrangeLessonState(student, firstLesson.id, lessonState);

        const result = await reopenLesson(student.user.id, firstLesson.id, resetStarted);

        const lessonProgress = await helpers.findSingleLessonProgress(
          student.user.id,
          firstLesson.id,
        );
        expect(result).toEqual({ messageKey: expectedMessageKey });
        expect(
          lessonProgress
            ? {
                isStarted: lessonProgress.isStarted,
                isCompleted: lessonProgress.completedAt !== null,
              }
            : null,
        ).toEqual(expectedLessonProgress);
        expect(await helpers.countOutboxEvents([LESSON_PROGRESS_CHANGED_EVENT_TYPE])).toEqual({
          [LESSON_PROGRESS_CHANGED_EVENT_TYPE]: expectedChangedEventCount,
        });
      },
    );

    it("reopens the chapter and the course the lesson had completed", async () => {
      const { course, student, firstLesson } = await arrangeEnrolledStudentInCourse([
        [LESSON_TYPES.CONTENT],
      ]);
      await arrangeLessonState(student, firstLesson.id, LEARNER_LESSON_STATES.COMPLETED);

      await reopenLesson(student.user.id, firstLesson.id, false);

      expect(await helpers.findChapterProgress(student.user.id, course.id)).toEqual([
        expect.objectContaining({ completedLessonCount: 0, completedAt: null }),
      ]);
      expect(await helpers.findCourseEnrollmentProgress(student.user.id, course.id)).toMatchObject({
        progress: COURSE_PROGRESS_STATUSES.IN_PROGRESS,
        completedAt: null,
        finishedChapterCount: 0,
      });
    });

    it("names the learner and the lesson in the progress change event", async () => {
      const { course, student, firstLesson } = await arrangeEnrolledStudentInCourse([
        [LESSON_TYPES.CONTENT],
      ]);
      await arrangeLessonState(student, firstLesson.id, LEARNER_LESSON_STATES.COMPLETED);

      await reopenLesson(student.user.id, firstLesson.id, false);

      expect(await helpers.findOutboxPayloads(LESSON_PROGRESS_CHANGED_EVENT_TYPE)).toEqual([
        {
          data: {
            userId: student.user.id,
            courseId: course.id,
            lessonId: firstLesson.id,
            actor: expect.objectContaining({ userId: student.user.id }),
          },
        },
      ]);
    });
    it("announces the chapter as finished again once a reopened lesson is completed again", async () => {
      const { student, firstLesson } = await arrangeEnrolledStudentInCourse([
        [LESSON_TYPES.CONTENT],
      ]);
      await arrangeLessonState(student, firstLesson.id, LEARNER_LESSON_STATES.COMPLETED);
      await reopenLesson(student.user.id, firstLesson.id, false);

      await helpers.completeLessonOverHttp(student, firstLesson.id);

      expect(await helpers.countOutboxEvents([PROGRESS_EVENT_TYPES.CHAPTER_FINISHED])).toEqual({
        [PROGRESS_EVENT_TYPES.CHAPTER_FINISHED]: 2,
      });
    });
  });

  describe("starting a lesson", () => {
    it.each(LESSON_START_CASES)(
      "marks a $lessonType lesson as started ($expectedIsStarted)",
      async ({ lessonType, expectedIsStarted }) => {
        const { student, firstLesson } = await arrangeEnrolledStudentInCourse([[lessonType]]);

        await startLesson(student.user.id, firstLesson.id);

        expect(
          await helpers.findSingleLessonProgress(student.user.id, firstLesson.id),
        ).toMatchObject({ isStarted: expectedIsStarted, completedAt: null });
      },
    );

    it("leaves a completed lesson as it is", async () => {
      const { student, firstLesson } = await arrangeEnrolledStudentInCourse([
        [LESSON_TYPES.CONTENT],
      ]);
      await helpers.completeLessonOverHttp(student, firstLesson.id);

      await startLesson(student.user.id, firstLesson.id);

      expect(await helpers.findSingleLessonProgress(student.user.id, firstLesson.id)).toMatchObject(
        { isStarted: false, completedAt: expect.any(String) },
      );
    });
  });

  describe("removing a lesson", () => {
    const arrangeCourseWithOneOpenLesson = async () => {
      const enrolled = await arrangeEnrolledStudentInCourse([
        [LESSON_TYPES.CONTENT, LESSON_TYPES.CONTENT],
      ]);
      const openLesson = requirePresent(enrolled.courseChapters[0]?.lessons[1], "open lesson");
      await helpers.completeLessonOverHttp(enrolled.student, enrolled.firstLesson.id);
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      return { ...enrolled, openLesson, admin };
    };

    it("completes the chapter and course of learners who finished every remaining lesson", async () => {
      const { course, student, openLesson, admin } = await arrangeCourseWithOneOpenLesson();

      await helpers.removeLessonOverHttp(admin, openLesson.id);
      await helpers.waitForCourseEnrollmentProgress(student.user.id, course.id, isCourseCompleted);

      expect(await helpers.findChapterProgress(student.user.id, course.id)).toEqual([
        expect.objectContaining({ completedLessonCount: 1, completedAt: expect.any(String) }),
      ]);
      expect(await helpers.findCourseEnrollmentProgress(student.user.id, course.id)).toMatchObject({
        progress: COURSE_PROGRESS_STATUSES.COMPLETED,
        finishedChapterCount: 1,
      });
      expect(
        await helpers.countOutboxEvents([
          PROGRESS_EVENT_TYPES.CHAPTER_FINISHED,
          PROGRESS_EVENT_TYPES.COURSE_COMPLETED,
        ]),
      ).toEqual({
        [PROGRESS_EVENT_TYPES.CHAPTER_FINISHED]: 1,
        [PROGRESS_EVENT_TYPES.COURSE_COMPLETED]: 1,
      });
    });

    it("names the admin who removed the lesson and records the learner's course language", async () => {
      const { course, student, openLesson, admin } = await arrangeCourseWithOneOpenLesson();

      await helpers.removeLessonOverHttp(admin, openLesson.id);
      await helpers.waitForCourseEnrollmentProgress(student.user.id, course.id, isCourseCompleted);

      const removedByAdmin = expect.objectContaining({
        actor: expect.objectContaining({ userId: admin.user.id }),
      });
      expect(await helpers.findOutboxPayloads(PROGRESS_EVENT_TYPES.CHAPTER_FINISHED)).toEqual([
        { chapterFinishedData: removedByAdmin },
      ]);
      expect(await helpers.findOutboxPayloads(PROGRESS_EVENT_TYPES.COURSE_FINISHED)).toEqual([
        { courseFinishedData: removedByAdmin },
      ]);
      expect(await helpers.findCourseEnrollmentProgress(student.user.id, course.id)).toMatchObject({
        courseCompletionMetadata: { completed_language: SUPPORTED_LANGUAGES.EN },
      });
    });

    it("completes the course once the learner's only unfinished chapter has no lessons left", async () => {
      const { course, courseChapters, student, firstLesson } = await arrangeEnrolledStudentInCourse(
        [[LESSON_TYPES.CONTENT], [LESSON_TYPES.CONTENT]],
      );
      const emptiedChapter = requirePresent(courseChapters[1], "emptied chapter");
      const removedLesson = requirePresent(emptiedChapter.lessons[0], "removed lesson");
      await helpers.completeLessonOverHttp(student, firstLesson.id);
      await helpers.completeLessonOverHttp(student, removedLesson.id);
      await reopenLesson(student.user.id, removedLesson.id, false);
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      await helpers.removeLessonOverHttp(admin, removedLesson.id);
      await runInTenant(() =>
        app.get(CourseProgressRecountService).recountCourseProgress({
          courseId: course.id,
          chapterId: emptiedChapter.chapter.id,
          actorId: admin.user.id,
        }),
      );

      expect(await helpers.findChapterProgress(student.user.id, course.id)).toContainEqual(
        expect.objectContaining({ chapterId: emptiedChapter.chapter.id, completedAt: null }),
      );
      expect(await helpers.findCourseEnrollmentProgress(student.user.id, course.id)).toMatchObject({
        progress: COURSE_PROGRESS_STATUSES.COMPLETED,
        finishedChapterCount: 1,
      });
      expect(await helpers.fetchCourseProgress(student, course.id)).toEqual({
        isCompleted: true,
        progressPercentage: 100,
        completedChapterCount: 1,
        courseChapterCount: 1,
      });
    });

    it("leaves enrolled learners without progress in the chapter untouched", async () => {
      const { course, student, openLesson, admin } = await arrangeCourseWithOneOpenLesson();
      const idleStudent = await helpers.arrangeEnrolledStudent(course.id);

      await helpers.removeLessonOverHttp(admin, openLesson.id);
      await helpers.waitForCourseEnrollmentProgress(student.user.id, course.id, isCourseCompleted);

      expect(await helpers.findChapterProgress(idleStudent.user.id, course.id)).toEqual([]);
      expect(
        await helpers.findCourseEnrollmentProgress(idleStudent.user.id, course.id),
      ).toMatchObject({ progress: COURSE_PROGRESS_STATUSES.NOT_STARTED, completedAt: null });
    });
  });

  describe("changing course content", () => {
    it("keeps a completed course completed while the learner works through an added chapter", async () => {
      const { course, student, firstLesson } = await arrangeEnrolledStudentInCourse([
        [LESSON_TYPES.CONTENT],
      ]);
      await helpers.completeLessonOverHttp(student, firstLesson.id);
      const { lessons: addedLessons } = await helpers.arrangeChapterAddedToCourse(course.id, [
        LESSON_TYPES.CONTENT,
        LESSON_TYPES.CONTENT,
      ]);

      await helpers.completeLessonOverHttp(student, addedLessons[0].id);

      expect(await helpers.findCourseEnrollmentProgress(student.user.id, course.id)).toMatchObject({
        progress: COURSE_PROGRESS_STATUSES.COMPLETED,
        completedAt: expect.any(String),
        finishedChapterCount: 1,
      });
      expect(await helpers.fetchCourseProgress(student, course.id)).toEqual({
        isCompleted: true,
        progressPercentage: 100,
        completedChapterCount: 1,
        courseChapterCount: 2,
      });
    });

    it("completes the course for learners who finished every chapter that remains after a removal", async () => {
      const { course, courseChapters, student, firstLesson } = await arrangeEnrolledStudentInCourse(
        [[LESSON_TYPES.CONTENT], [LESSON_TYPES.CONTENT]],
      );
      const removedChapter = requirePresent(courseChapters[1]?.chapter, "second chapter");
      await helpers.completeLessonOverHttp(student, firstLesson.id);
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      await helpers.removeChapterOverHttp(admin, removedChapter.id);
      await helpers.waitForCourseEnrollmentProgress(student.user.id, course.id, isCourseCompleted);

      expect(await helpers.findCourseEnrollmentProgress(student.user.id, course.id)).toMatchObject({
        progress: COURSE_PROGRESS_STATUSES.COMPLETED,
        finishedChapterCount: 1,
      });
      expect(await helpers.fetchCourseProgress(student, course.id)).toEqual({
        isCompleted: true,
        progressPercentage: 100,
        completedChapterCount: 1,
        courseChapterCount: 1,
      });
    });

    it("recounts learners whose only finished chapter was removed", async () => {
      const { course, courseChapters, student, firstLesson } = await arrangeEnrolledStudentInCourse(
        [[LESSON_TYPES.CONTENT], [LESSON_TYPES.CONTENT]],
      );
      const finishedChapter = requirePresent(courseChapters[0]?.chapter, "finished chapter");
      await helpers.completeLessonOverHttp(student, firstLesson.id);
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      await helpers.removeChapterOverHttp(admin, finishedChapter.id);
      await helpers.waitForCourseEnrollmentProgress(
        student.user.id,
        course.id,
        (enrollmentProgress) => enrollmentProgress?.finishedChapterCount === 0,
      );

      expect(await helpers.fetchCourseProgress(student, course.id)).toEqual({
        isCompleted: false,
        progressPercentage: 0,
        completedChapterCount: 0,
        courseChapterCount: 1,
      });
    });

    it("does not complete the course for learners when every chapter was removed", async () => {
      const { course, courseChapters, student, firstLesson } = await arrangeEnrolledStudentInCourse(
        [[LESSON_TYPES.CONTENT], [LESSON_TYPES.CONTENT]],
      );
      await helpers.completeLessonOverHttp(student, firstLesson.id);
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      for (const { chapter } of courseChapters) {
        await helpers.removeChapterOverHttp(admin, chapter.id);
      }
      await helpers.waitForCourseEnrollmentProgress(
        student.user.id,
        course.id,
        (enrollmentProgress) => enrollmentProgress?.finishedChapterCount === 0,
      );

      expect(await helpers.findCourseEnrollmentProgress(student.user.id, course.id)).toMatchObject({
        progress: COURSE_PROGRESS_STATUSES.IN_PROGRESS,
        completedAt: null,
      });
      expect(await helpers.countOutboxEvents([PROGRESS_EVENT_TYPES.COURSE_COMPLETED])).toEqual({
        [PROGRESS_EVENT_TYPES.COURSE_COMPLETED]: 0,
      });
    });

    it("shows a learner's progress over the chapters a course has now", async () => {
      const { course, student, firstLesson } = await arrangeEnrolledStudentInCourse([
        [LESSON_TYPES.CONTENT],
        [LESSON_TYPES.CONTENT],
      ]);
      await helpers.completeLessonOverHttp(student, firstLesson.id);
      await helpers.arrangeChapterAddedToCourse(course.id, [LESSON_TYPES.CONTENT]);

      expect(await helpers.fetchCourseProgress(student, course.id)).toEqual({
        isCompleted: false,
        progressPercentage: 33,
        completedChapterCount: 1,
        courseChapterCount: 3,
      });
    });
  });
});
