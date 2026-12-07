import { faker } from "@faker-js/faker";
import {
  COURSE_STATUSES,
  LESSON_TYPES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { FileService } from "src/file/file.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createLessonFactory } from "../../../test/factory/lesson.factory";
import { createTenantFactory } from "../../../test/factory/tenant.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import {
  LESSON_TABLES,
  createCacheManagerMock,
  createFileServiceMock,
  createLessonHelpers,
  resetCacheManagerMock,
  resetFileServiceMock,
} from "../../../test/helpers/lesson";
import { truncateTables } from "../../../test/helpers/test-helpers";

import {
  LESSON_COMPLETION_CASES,
  LESSON_COMPLETION_REJECTION_KINDS,
  LESSON_COMPLETION_REJECTIONS,
  LESSON_LEARNERS,
} from "./lesson-progress.scenarios";

import type { LessonCompletionRejectionKind, LessonLearner } from "./lesson-progress.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { CourseStatus } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

const PLAIN_TEXT_DESCRIPTION = "Test content";

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

describe("Lesson progress (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let runAsTenant: <T>(tenantId: UUIDType, fn: () => Promise<T>) => Promise<T>;
  let helpers: ReturnType<typeof createLessonHelpers>;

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
    runAsTenant = e2e.runAsTenant;
    runInTenant = (fn) => runAsTenant(e2e.defaultTenantId, fn);
    helpers = createLessonHelpers({ app, db, runInTenant });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, LESSON_TABLES);
    resetFileServiceMock(fileServiceMock);
    resetCacheManagerMock(cacheManagerMock);
    await helpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, LESSON_TABLES);
  });

  const arrangeContentLesson = async (authorId: UUIDType, status: CourseStatus) => {
    const course = await helpers.arrangeCourse({ authorId, status, chapterCount: 1 });
    const chapter = await helpers.arrangeChapter(course.id, { authorId });
    const lesson = await helpers.arrangeLesson(chapter.id, {
      description: { en: PLAIN_TEXT_DESCRIPTION },
    });

    return { courseId: course.id, lessonId: lesson.id };
  };

  const completeLesson = (actor: SignedInUser, lessonId: UUIDType, expectedStatus = 201) =>
    request(app.getHttpServer())
      .post("/api/studentLessonProgress")
      .query({ id: lessonId, language: SUPPORTED_LANGUAGES.EN })
      .set("Cookie", actor.cookies)
      .expect(expectedStatus);

  describe("POST /api/studentLessonProgress", () => {
    const arrangeLearner = async (learner: LessonLearner) => {
      const arrangeOthersLesson = async () => {
        const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

        return arrangeContentLesson(author.id, COURSE_STATUSES.PUBLISHED);
      };

      return match(learner)
        .with(LESSON_LEARNERS.ENROLLED_CONTENT_CREATOR, async () => {
          const actor = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
          const { courseId, lessonId } = await arrangeOthersLesson();
          await helpers.arrangeEnrollment(actor.user.id, courseId);

          return { actor, lessonId };
        })
        .with(LESSON_LEARNERS.ENROLLED_AUTHOR, async () => {
          const actor = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
          const { courseId, lessonId } = await arrangeContentLesson(
            actor.user.id,
            COURSE_STATUSES.PUBLISHED,
          );
          await helpers.arrangeEnrollment(actor.user.id, courseId);

          return { actor, lessonId };
        })
        .with(LESSON_LEARNERS.ADMIN, async () => {
          const actor = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
          const { lessonId } = await arrangeOthersLesson();

          return { actor, lessonId };
        })
        .with(LESSON_LEARNERS.ADMIN_IN_LEARNING_MODE, async () => {
          const actor = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
          const { courseId, lessonId } = await arrangeOthersLesson();
          await helpers.arrangeLearningMode(actor.user.id, courseId);

          return { actor, lessonId };
        })
        .exhaustive();
    };

    it.each(LESSON_COMPLETION_CASES)(
      "completes the lesson ($expectedCompleted) for $learner",
      async ({ learner, expectedCompleted }) => {
        const { actor, lessonId } = await arrangeLearner(learner);

        await completeLesson(actor, lessonId);

        const expectedProgress = match(expectedCompleted)
          .with(true, () => [expect.objectContaining({ completedAt: expect.any(String) })])
          .with(false, () => [])
          .exhaustive();

        expect(await helpers.findLessonProgress(actor.user.id, lessonId)).toEqual(expectedProgress);
      },
    );

    it("rejects progress in a draft course", async () => {
      const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const { courseId, lessonId } = await arrangeContentLesson(author.id, COURSE_STATUSES.DRAFT);
      await helpers.arrangeLearningMode(admin.user.id, courseId);

      const response = await completeLesson(admin, lessonId, 403);

      expect(response.body).toMatchObject({ message: "modernCourseView.draftCourseTooltip" });
      expect(await helpers.findLessonProgress(admin.user.id, lessonId)).toEqual([]);
    });
  });

  describe("POST /api/studentLessonProgress as an enrolled student", () => {
    const arrangeEnrolledStudentInTwoLessonChapter = async () => {
      const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const student = await helpers.arrangeSignedInStudent();
      const { course, chapters } = await helpers.arrangeCourseWithContent({
        authorId: author.id,
        contentShape: [{ lessonTypes: [LESSON_TYPES.CONTENT, LESSON_TYPES.CONTENT] }],
      });
      await helpers.arrangeEnrollment(student.user.id, course.id);
      const [{ chapter, lessons }] = chapters;

      return { student, courseId: course.id, chapterId: chapter.id, lessons };
    };

    const arrangeLessonInOtherTenant = async () => {
      const otherTenant = await createTenantFactory(dbAdmin).create();

      return runAsTenant(otherTenant.id, async () => {
        const author = await createUserFactory(db).create({ tenantId: otherTenant.id });
        const course = await createCourseFactory(db).create({
          authorId: author.id,
          status: COURSE_STATUSES.PUBLISHED,
        });
        const chapter = await createChapterFactory(db).create({
          courseId: course.id,
          authorId: author.id,
          lessonCount: 1,
        });

        return createLessonFactory(db).create({ chapterId: chapter.id });
      });
    };

    const arrangeRejectedLessonId = async (
      student: SignedInUser,
      kind: LessonCompletionRejectionKind,
    ): Promise<UUIDType> => {
      return match(kind)
        .with(LESSON_COMPLETION_REJECTION_KINDS.UNSUBMITTED_QUIZ, async () => {
          const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
          const { course, lesson } = await helpers.arrangeQuizCourse({ authorId: author.id });
          await helpers.arrangeEnrollment(student.user.id, course.id);

          return lesson.id;
        })
        .with(LESSON_COMPLETION_REJECTION_KINDS.UNKNOWN_LESSON, async () => faker.string.uuid())
        .with(LESSON_COMPLETION_REJECTION_KINDS.OTHER_TENANT_LESSON, async () => {
          const lesson = await arrangeLessonInOtherTenant();

          return lesson.id;
        })
        .exhaustive();
    };

    it("records the completed lesson and counts it towards its chapter", async () => {
      const { student, courseId, chapterId, lessons } =
        await arrangeEnrolledStudentInTwoLessonChapter();

      await completeLesson(student, lessons[0].id);

      expect(await helpers.findStudentCourseProgress(student.user.id, courseId)).toMatchObject({
        chapterProgress: [{ chapterId, completedLessonCount: 1 }],
        lessonProgress: [{ lessonId: lessons[0].id, completedAt: expect.any(String) }],
      });
    });

    it("counts a lesson completed twice only once", async () => {
      const { student, courseId, chapterId, lessons } =
        await arrangeEnrolledStudentInTwoLessonChapter();

      await completeLesson(student, lessons[0].id);
      await completeLesson(student, lessons[0].id);

      expect(await helpers.findStudentCourseProgress(student.user.id, courseId)).toMatchObject({
        chapterProgress: [{ chapterId, completedLessonCount: 1 }],
        lessonProgress: [{ lessonId: lessons[0].id }],
      });
    });

    it("counts every completed lesson of the chapter", async () => {
      const { student, courseId, chapterId, lessons } =
        await arrangeEnrolledStudentInTwoLessonChapter();

      for (const lesson of lessons) await completeLesson(student, lesson.id);

      const { chapterProgress } = await helpers.findStudentCourseProgress(
        student.user.id,
        courseId,
      );
      expect(chapterProgress).toEqual([
        expect.objectContaining({ chapterId, completedLessonCount: 2 }),
      ]);
    });

    it("records no progress for a lesson of a course the student is not enrolled in", async () => {
      const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const student = await helpers.arrangeSignedInStudent();
      const { lessonId } = await arrangeContentLesson(author.id, COURSE_STATUSES.PUBLISHED);

      await completeLesson(student, lessonId);

      expect(await helpers.findLessonProgress(student.user.id, lessonId)).toEqual([]);
    });

    it.each(LESSON_COMPLETION_REJECTIONS)(
      "rejects completing $case with $expectedStatus",
      async ({ kind, expectedStatus, expectedMessage }) => {
        const student = await helpers.arrangeSignedInStudent();
        const lessonId = await arrangeRejectedLessonId(student, kind);

        const response = await completeLesson(student, lessonId, expectedStatus);

        expect(response.body).toMatchObject({ message: expectedMessage });
        expect(await helpers.findLessonProgress(student.user.id, lessonId)).toEqual([]);
      },
    );
  });

  describe("GET /api/lesson/:id", () => {
    it("lets an admin preview a draft lesson outside learning mode", async () => {
      const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const { lessonId } = await arrangeContentLesson(author.id, COURSE_STATUSES.DRAFT);

      expect(await helpers.fetchLesson(admin, lessonId)).toMatchObject({ id: lessonId });
    });
  });
});
