import { ENTITY_TYPES, LESSON_TYPES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { FileService } from "src/file/file.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { lessons } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createGroupCourseFactory } from "../../../test/factory/group-course.factory";
import { createGroupFactory } from "../../../test/factory/group.factory";
import { createResourceFactory } from "../../../test/factory/resource.factory";
import {
  LESSON_TABLES,
  PUBLIC_VIDEO_CONTENT,
  createCacheManagerMock,
  createFileServiceMock,
  createLessonHelpers,
  resetCacheManagerMock,
  resetFileServiceMock,
} from "../../../test/helpers/lesson";
import { truncateTables } from "../../../test/helpers/test-helpers";

import {
  EMBED_RESOURCE,
  LESSON_PROGRESS_OUTCOMES,
  LESSON_VIEWERS,
  LESSON_VIEW_CASES,
  LESSON_VIEW_REJECTION_CASES,
  QUIZ_RETAKE_REJECTIONS,
  QUIZ_RETAKE_REJECTION_CASES,
  RESOURCE_ATTACHMENTS,
  RESOURCE_STREAM_CASES,
  RESOURCE_STREAM_REJECTION_CASES,
  VIDEO_CONTENT_TYPE,
} from "./lesson-view-access.scenarios";

import type {
  LessonViewer,
  QuizRetakeRejection,
  ResourceAttachment,
} from "./lesson-view-access.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { LessonTypes } from "src/lesson/lesson.type";
import type { SignedInUser } from "test/helpers/course-enrollment";

const VIEW_ACCESS_TABLES: Parameters<typeof truncateTables>[1] = [
  "group_manager_groups",
  ...LESSON_TABLES,
];

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

describe("Lesson view access (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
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
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    helpers = createLessonHelpers({ app, db, runInTenant });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, VIEW_ACCESS_TABLES);
    resetFileServiceMock(fileServiceMock);
    resetCacheManagerMock(cacheManagerMock);
    await helpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, VIEW_ACCESS_TABLES);
  });

  const sendAs = (actor: SignedInUser, pendingRequest: request.Test) =>
    pendingRequest.set("Cookie", actor.cookies);

  const arrangeCourseLesson = async (lessonType: LessonTypes = LESSON_TYPES.CONTENT) => {
    const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
    const { course, chapters } = await helpers.arrangeCourseWithContent({
      authorId: author.user.id,
      contentShape: [{ lessonTypes: [lessonType] }],
    });
    const [lesson] = chapters[0].lessons;

    return { author, courseId: course.id, lessonId: lesson.id };
  };

  /** Signs in a group manager whose group has the course assigned. */
  const arrangeManagerOfCourseGroup = async (courseId: UUIDType) => {
    const manager = await helpers.arrangeSignedInGroupManager();
    await runInTenant(async () => {
      const group = await createGroupFactory(db).withManagers([manager.user.id]).create();
      await createGroupCourseFactory(db).create({ groupId: group.id, courseId });
    });

    return manager;
  };

  const arrangeManagerOfUnrelatedGroup = async () => {
    const manager = await helpers.arrangeSignedInGroupManager();
    await runInTenant(() => createGroupFactory(db).withManagers([manager.user.id]).create());

    return manager;
  };

  const arrangeViewer = (viewer: LessonViewer, courseId: UUIDType, author: SignedInUser) =>
    match(viewer)
      .with(LESSON_VIEWERS.ENROLLED_STUDENT, async () => {
        const student = await helpers.arrangeSignedInStudent();
        await helpers.arrangeEnrollment(student.user.id, courseId);

        return student;
      })
      .with(LESSON_VIEWERS.UNENROLLED_STUDENT, () => helpers.arrangeSignedInStudent())
      .with(LESSON_VIEWERS.COURSE_AUTHOR, async () => author)
      .with(LESSON_VIEWERS.OTHER_CONTENT_CREATOR, () =>
        helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR),
      )
      .with(LESSON_VIEWERS.ADMIN, () => helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN))
      .with(LESSON_VIEWERS.MANAGING_GROUP_MANAGER, () => arrangeManagerOfCourseGroup(courseId))
      .with(LESSON_VIEWERS.UNRELATED_GROUP_MANAGER, () => arrangeManagerOfUnrelatedGroup())
      .exhaustive();

  const viewLesson = (viewer: SignedInUser, lessonId: UUIDType) =>
    sendAs(viewer, request(app.getHttpServer()).get(`/api/lesson/${lessonId}`)).query({
      language: SUPPORTED_LANGUAGES.EN,
    });

  describe("GET /api/lesson/:id", () => {
    it.each(LESSON_VIEW_CASES)(
      "shows the lesson to $viewer and $progress",
      async ({ viewer, progress }) => {
        const { author, courseId, lessonId } = await arrangeCourseLesson();
        const lessonViewer = await arrangeViewer(viewer, courseId, author);

        const response = await viewLesson(lessonViewer, lessonId).expect(200);

        expect(response.body.data).toMatchObject({ id: lessonId, type: LESSON_TYPES.CONTENT });
        expect(await helpers.findLessonProgress(lessonViewer.user.id, lessonId)).toEqual(
          match(progress)
            .with(LESSON_PROGRESS_OUTCOMES.STARTED, () => [
              expect.objectContaining({ studentId: lessonViewer.user.id, lessonId }),
            ])
            .with(LESSON_PROGRESS_OUTCOMES.UNTOUCHED, () => [])
            .exhaustive(),
        );
      },
    );

    it.each(LESSON_VIEW_REJECTION_CASES)(
      "hides the lesson from $viewer",
      async ({ viewer, expectedStatus, expectedMessage }) => {
        const { author, courseId, lessonId } = await arrangeCourseLesson();
        const lessonViewer = await arrangeViewer(viewer, courseId, author);

        const response = await viewLesson(lessonViewer, lessonId).expect(expectedStatus);

        expect(response.body).toMatchObject({ message: expectedMessage });
        expect(await helpers.findLessonProgress(lessonViewer.user.id, lessonId)).toEqual([]);
      },
    );

    it("lists the embedded resources of an embed lesson", async () => {
      const { author, courseId, lessonId } = await arrangeCourseLesson(LESSON_TYPES.EMBED);
      const student = await arrangeViewer(LESSON_VIEWERS.ENROLLED_STUDENT, courseId, author);
      const resourceId = crypto.randomUUID();
      fileServiceMock.getResourcesForEntity.mockResolvedValue([
        { id: resourceId, reference: EMBED_RESOURCE.fileUrl, ...EMBED_RESOURCE },
      ]);

      const response = await viewLesson(student, lessonId).expect(200);

      expect(response.body.data.lessonResources).toEqual([
        {
          id: resourceId,
          fileUrl: EMBED_RESOURCE.fileUrl,
          fileUrlError: false,
          contentType: EMBED_RESOURCE.contentType,
          title: EMBED_RESOURCE.title,
          description: EMBED_RESOURCE.description,
          allowFullscreen: true,
        },
      ]);
    });
  });

  describe("GET /api/lesson/lesson-resource/:resourceId - signed in", () => {
    const arrangeResource = (
      attachment: ResourceAttachment,
      lessonId: UUIDType,
      uploaderId: UUIDType,
    ) =>
      runInTenant(() =>
        match(attachment)
          .with(RESOURCE_ATTACHMENTS.LESSON, () =>
            createResourceFactory(db)
              .linkedTo({ entityId: lessonId, entityType: ENTITY_TYPES.LESSON })
              .create({ contentType: VIDEO_CONTENT_TYPE, uploadedBy: uploaderId }),
          )
          .with(RESOURCE_ATTACHMENTS.UNATTACHED, () =>
            createResourceFactory(db).create({
              contentType: VIDEO_CONTENT_TYPE,
              uploadedBy: uploaderId,
            }),
          )
          .exhaustive(),
      );

    const requestResource = (viewer: SignedInUser, resourceId: UUIDType) =>
      sendAs(viewer, request(app.getHttpServer()).get(`/api/lesson/lesson-resource/${resourceId}`));

    it.each(RESOURCE_STREAM_CASES)(
      "streams a resource $attachment to $viewer",
      async ({ viewer, attachment }) => {
        const { author, courseId, lessonId } = await arrangeCourseLesson();
        const resource = await arrangeResource(attachment, lessonId, author.user.id);
        const resourceViewer = await arrangeViewer(viewer, courseId, author);

        const response = await requestResource(resourceViewer, resource.id).expect(200);

        expect(response.body.toString()).toBe(PUBLIC_VIDEO_CONTENT);
      },
    );

    it.each(RESOURCE_STREAM_REJECTION_CASES)(
      "refuses a resource $attachment to $viewer with $expectedStatus",
      async ({ viewer, attachment, expectedStatus, expectedMessage }) => {
        const { author, courseId, lessonId } = await arrangeCourseLesson();
        const resource = await arrangeResource(attachment, lessonId, author.user.id);
        const resourceViewer = await arrangeViewer(viewer, courseId, author);

        const response = await requestResource(resourceViewer, resource.id).expect(expectedStatus);

        expect(response.body).toMatchObject({ message: expectedMessage });
      },
    );
  });

  describe("DELETE /api/lesson/delete-student-quiz-answers", () => {
    const arrangeRejectedRetake = async (rejection: QuizRetakeRejection) => {
      const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const quiz = await helpers.arrangeQuizCourse({ authorId: author.user.id });
      const student = await helpers.arrangeSignedInStudent();
      await helpers.arrangeEnrollment(student.user.id, quiz.course.id);

      await match(rejection)
        .with(QUIZ_RETAKE_REJECTIONS.NOT_ANSWERED_YET, async () => undefined)
        .with(QUIZ_RETAKE_REJECTIONS.ATTEMPT_LIMIT_REACHED, async () => {
          await runInTenant(() =>
            db
              .update(lessons)
              .set({ attemptsLimit: 1, quizCooldownInHours: 24 })
              .where(eq(lessons.id, quiz.lesson.id)),
          );
          await helpers
            .submitQuizAnswers(student, quiz.lesson.id, [
              { questionId: quiz.question.id, answers: [{ answerId: quiz.wrongOptionId }] },
            ])
            .expect(201);
        })
        .exhaustive();

      return { student, lessonId: quiz.lesson.id };
    };

    it.each(QUIZ_RETAKE_REJECTION_CASES)(
      "refuses a retake when $rejection",
      async ({ rejection, expectedMessage }) => {
        const { student, lessonId } = await arrangeRejectedRetake(rejection);
        const progressBefore = await helpers.findLessonProgress(student.user.id, lessonId);

        const response = await sendAs(
          student,
          request(app.getHttpServer()).delete("/api/lesson/delete-student-quiz-answers"),
        )
          .query({ lessonId })
          .expect(409);

        expect(response.body).toMatchObject({ message: expectedMessage });
        expect(await helpers.findLessonProgress(student.user.id, lessonId)).toEqual(progressBefore);
      },
    );
  });
});
