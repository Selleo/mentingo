import { LESSON_TYPES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { asc, eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { FileService } from "src/file/file.service";
import { getContextKey } from "src/file/utils/resourceCacheKeys";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  aiMentorLessons,
  assessmentQuestionChoiceOptions,
  assessmentQuestions,
  assessments,
  resourceEntity,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createAiMentorLessonFactory } from "../../../test/factory/ai-mentor-lesson.factory";
import { createResourceFactory } from "../../../test/factory/resource.factory";
import {
  LESSON_TABLES,
  UPLOADED_FILE_KEY,
  createCacheManagerMock,
  createFileServiceMock,
  createLessonHelpers,
  resetCacheManagerMock,
  resetFileServiceMock,
} from "../../../test/helpers/lesson";
import { truncateTables } from "../../../test/helpers/test-helpers";
import { createPngUploadFixture } from "../../../test/helpers/upload-fixtures";

import {
  AI_MENTOR_AVATAR_REFERENCE,
  ALLOWED_AUTHORING_ACTOR_CASES,
  AUTHORING_ACTORS,
  AUTHORING_OPERATIONS,
  AUTHORING_OPERATION_CASES,
  DENIED_AUTHORING_ACTOR_CASES,
  DISPLAY_ORDER_MOVES,
  EMBED_URL,
  LESSON_TITLE,
  QUIZ_LESSON_BODY,
  RENAMED_LESSON_TITLE,
} from "./lesson-authoring-access.scenarios";

import type { AuthoringActor, AuthoringOperationCase } from "./lesson-authoring-access.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { LessonTypes } from "src/lesson/lesson.type";
import type { SignedInUser } from "test/helpers/course-enrollment";

jest.mock("src/file/validation/detectFileType", () =>
  jest.requireActual("../../../test/helpers/file-type-detection-double"),
);

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

describe("Lesson authoring access (e2e)", () => {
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
    await truncateTables(dbAdmin, LESSON_TABLES);
    resetFileServiceMock(fileServiceMock);
    resetCacheManagerMock(cacheManagerMock);
    await helpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, LESSON_TABLES);
  });

  const sendAs = (actor: SignedInUser, pendingRequest: request.Test) =>
    pendingRequest.set("Cookie", actor.cookies);

  const arrangeAiMentorLesson = (chapterId: UUIDType, avatarReference: string | null) =>
    runInTenant(async () => {
      const lesson = await arrangeTypedLesson(chapterId, LESSON_TYPES.AI_MENTOR);
      await createAiMentorLessonFactory(db).create({ lessonId: lesson.id, avatarReference });

      return lesson;
    });

  const arrangeTypedLesson = (chapterId: UUIDType, type: LessonTypes) =>
    helpers.arrangeLesson(chapterId, { type, title: { en: LESSON_TITLE } });

  const findAiMentorAvatarReference = (lessonId: UUIDType) =>
    runInTenant(async () => {
      const [aiMentorLesson] = await db
        .select({ avatarReference: aiMentorLessons.avatarReference })
        .from(aiMentorLessons)
        .where(eq(aiMentorLessons.lessonId, lessonId));

      return aiMentorLesson.avatarReference;
    });

  const findQuizQuestions = (lessonId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          title: assessmentQuestions.title,
          optionLabel: assessmentQuestionChoiceOptions.label,
        })
        .from(assessmentQuestions)
        .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
        .leftJoin(
          assessmentQuestionChoiceOptions,
          eq(assessmentQuestionChoiceOptions.questionId, assessmentQuestions.id),
        )
        .where(eq(assessments.lessonId, lessonId))
        .orderBy(
          asc(assessmentQuestions.displayOrder),
          asc(assessmentQuestionChoiceOptions.displayOrder),
        ),
    );

  const findLinkedResourceIds = (lessonId: UUIDType) =>
    runInTenant(async () =>
      (
        await db
          .select({ resourceId: resourceEntity.resourceId })
          .from(resourceEntity)
          .where(eq(resourceEntity.entityId, lessonId))
      ).map(({ resourceId }) => resourceId),
    );

  const arrangeActor = (actor: AuthoringActor, author: SignedInUser) =>
    match(actor)
      .with(AUTHORING_ACTORS.COURSE_AUTHOR, async () => author)
      .with(AUTHORING_ACTORS.ADMIN, () => helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN))
      .with(AUTHORING_ACTORS.OTHER_CONTENT_CREATOR, () =>
        helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR),
      )
      .with(AUTHORING_ACTORS.STUDENT, () => helpers.arrangeSignedInStudent())
      .exhaustive();

  /**
   * Seeds the curriculum the operation acts on. Returns the request it sends and a reader of
   * everything that request may write, to compare before and after it.
   */
  const arrangeOperation = async ({ operation, seededLessonCount }: AuthoringOperationCase) => {
    const { author, courseId, chapterId } = await helpers.arrangeAuthorChapter(seededLessonCount);
    const server = app.getHttpServer();
    const findChapterState = () => helpers.findChapterLessons(chapterId);

    const { buildRequest, findWrittenState } = await match(operation)
      .with(AUTHORING_OPERATIONS.CREATE_CONTENT_LESSON, async () => ({
        buildRequest: () =>
          request(server)
            .post("/api/lesson/beta-create-lesson")
            .send({ title: LESSON_TITLE, type: LESSON_TYPES.CONTENT, chapterId }),
        findWrittenState: findChapterState,
      }))
      .with(AUTHORING_OPERATIONS.CREATE_EMBED_LESSON, async () => ({
        buildRequest: () =>
          request(server)
            .post("/api/lesson/create-lesson/embed")
            .send({
              title: LESSON_TITLE,
              type: LESSON_TYPES.EMBED,
              chapterId,
              resources: [{ fileUrl: EMBED_URL }],
            }),
        findWrittenState: findChapterState,
      }))
      .with(AUTHORING_OPERATIONS.CREATE_QUIZ_LESSON, async () => ({
        buildRequest: () =>
          request(server)
            .post("/api/lesson/beta-create-lesson/quiz")
            .send({ ...QUIZ_LESSON_BODY, chapterId }),
        findWrittenState: findChapterState,
      }))
      .with(AUTHORING_OPERATIONS.UPDATE_LESSON, async () => {
        const [lesson] = await helpers.arrangeChapterLessons(chapterId, 1);

        return {
          buildRequest: () =>
            request(server)
              .patch("/api/lesson/beta-update-lesson")
              .query({ id: lesson.id })
              .send({ title: RENAMED_LESSON_TITLE, language: SUPPORTED_LANGUAGES.EN }),
          findWrittenState: findChapterState,
        };
      })
      .with(AUTHORING_OPERATIONS.UPDATE_EMBED_LESSON, async () => {
        const lesson = await arrangeTypedLesson(chapterId, LESSON_TYPES.EMBED);

        return {
          buildRequest: () =>
            request(server)
              .patch(`/api/lesson/update-lesson/embed/${lesson.id}`)
              .send({
                title: RENAMED_LESSON_TITLE,
                type: LESSON_TYPES.EMBED,
                lessonId: lesson.id,
                language: SUPPORTED_LANGUAGES.EN,
                resources: [{ fileUrl: EMBED_URL }],
              }),
          findWrittenState: findChapterState,
        };
      })
      .with(AUTHORING_OPERATIONS.UPDATE_QUIZ_LESSON, async () => {
        const { lesson } = await helpers.arrangeQuizLesson({
          courseId,
          authorId: author.user.id,
        });

        return {
          buildRequest: () =>
            request(server)
              .patch("/api/lesson/beta-update-lesson/quiz")
              .query({ id: lesson.id })
              .send({
                ...QUIZ_LESSON_BODY,
                title: RENAMED_LESSON_TITLE,
                language: SUPPORTED_LANGUAGES.EN,
              }),
          findWrittenState: async () => ({
            lessons: await helpers.findChapterLessons(lesson.chapterId),
            questions: await findQuizQuestions(lesson.id),
          }),
        };
      })
      .with(AUTHORING_OPERATIONS.REORDER_LESSON, async () => {
        const [, lastLesson] = await helpers.arrangeChapterLessons(chapterId, 2);

        return {
          buildRequest: () =>
            request(server)
              .patch("/api/lesson/update-lesson-display-order")
              .send({ lessonId: lastLesson.id, displayOrder: 1 }),
          findWrittenState: findChapterState,
        };
      })
      .with(AUTHORING_OPERATIONS.DELETE_LESSON, async () => {
        const [lesson] = await helpers.arrangeChapterLessons(chapterId, 1);

        return {
          buildRequest: () => request(server).delete("/api/lesson").query({ lessonId: lesson.id }),
          findWrittenState: findChapterState,
        };
      })
      .with(AUTHORING_OPERATIONS.CLEAR_AI_MENTOR_AVATAR, async () => {
        const lesson = await arrangeAiMentorLesson(chapterId, AI_MENTOR_AVATAR_REFERENCE);

        return {
          buildRequest: () =>
            request(server).post("/api/lesson/ai-mentor/avatar").field("lessonId", lesson.id),
          findWrittenState: () => findAiMentorAvatarReference(lesson.id),
        };
      })
      .exhaustive();

    return { author, buildRequest, findWrittenState };
  };

  describe("course ownership", () => {
    describe.each(ALLOWED_AUTHORING_ACTOR_CASES)("$actor", ({ actor }) => {
      it.each(AUTHORING_OPERATION_CASES)("may $operation", async (operationCase) => {
        const { author, buildRequest, findWrittenState } = await arrangeOperation(operationCase);
        const editor = await arrangeActor(actor, author);
        const stateBefore = await findWrittenState();

        await sendAs(editor, buildRequest()).expect(operationCase.successStatus);

        expect(await findWrittenState()).not.toEqual(stateBefore);
      });
    });

    describe.each(DENIED_AUTHORING_ACTOR_CASES)("$actor", ({ actor, expectedMessage }) => {
      it.each(AUTHORING_OPERATION_CASES)(
        "may not $operation and leaves what it would write untouched",
        async (operationCase) => {
          const { author, buildRequest, findWrittenState } = await arrangeOperation(operationCase);
          const editor = await arrangeActor(actor, author);
          const stateBefore = await findWrittenState();

          const response = await sendAs(editor, buildRequest()).expect(403);

          expect(response.body).toMatchObject({ message: expectedMessage });
          expect(await findWrittenState()).toEqual(stateBefore);
        },
      );
    });
  });

  describe("PATCH /api/lesson/update-lesson-display-order", () => {
    it.each(DISPLAY_ORDER_MOVES)(
      "$move",
      async ({ movedLessonIndex, targetDisplayOrder, expectedOrderByIndex }) => {
        const { author, chapterId } = await helpers.arrangeAuthorChapter(3);
        const chapterLessons = await helpers.arrangeChapterLessons(chapterId, 3);

        await sendAs(
          author,
          request(app.getHttpServer()).patch("/api/lesson/update-lesson-display-order"),
        )
          .send({
            lessonId: chapterLessons[movedLessonIndex].id,
            displayOrder: targetDisplayOrder,
          })
          .expect(200);

        expect((await helpers.findChapterLessons(chapterId)).map(({ id }) => id)).toEqual(
          expectedOrderByIndex.map((lessonIndex) => chapterLessons[lessonIndex].id),
        );
      },
    );
  });

  describe("DELETE /api/lesson", () => {
    it("closes the display order gap and recounts the chapter", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(3);
      const [first, middle, last] = await helpers.arrangeChapterLessons(chapterId, 3);

      await sendAs(author, request(app.getHttpServer()).delete("/api/lesson"))
        .query({ lessonId: middle.id })
        .expect(200);

      expect(
        (await helpers.findChapterLessons(chapterId)).map(({ id, displayOrder }) => ({
          id,
          displayOrder,
        })),
      ).toEqual([
        { id: first.id, displayOrder: 1 },
        { id: last.id, displayOrder: 2 },
      ]);
      expect(await helpers.findChapterLessonCount(chapterId)).toBe(2);
    });

    it("returns not found for an unknown lesson", async () => {
      const { author } = await helpers.arrangeAuthorChapter();

      const response = await sendAs(author, request(app.getHttpServer()).delete("/api/lesson"))
        .query({ lessonId: crypto.randomUUID() })
        .expect(404);

      expect(response.body).toMatchObject({ message: "masterCourse.error.lessonNotFound" });
    });
  });

  describe("lesson context", () => {
    it("opens an empty upload context for the lesson being created", async () => {
      const { author } = await helpers.arrangeAuthorChapter();

      const response = await sendAs(
        author,
        request(app.getHttpServer()).post("/api/lesson/initialize-lesson-context"),
      ).expect(201);

      const { contextId } = response.body.data;
      expect(cacheManagerMock.set).toHaveBeenCalledWith(
        getContextKey(contextId),
        [],
        expect.any(Number),
      );
    });

    it("attaches the files uploaded in the context to the created lesson and closes it", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();
      const contextId = crypto.randomUUID();
      const uploadedResource = await runInTenant(() =>
        createResourceFactory(db).create({ uploadedBy: author.user.id }),
      );
      cacheManagerMock.get.mockImplementation(async (key: string) =>
        key === getContextKey(contextId) ? [uploadedResource.id] : undefined,
      );

      const response = await sendAs(
        author,
        request(app.getHttpServer()).post("/api/lesson/beta-create-lesson"),
      )
        .send({
          title: LESSON_TITLE,
          type: LESSON_TYPES.CONTENT,
          description: `<img src="/api/lesson/lesson-resource/${uploadedResource.id}" />`,
          chapterId,
          contextId,
        })
        .expect(201);

      expect(await findLinkedResourceIds(response.body.data.id)).toEqual([uploadedResource.id]);
      expect(cacheManagerMock.del).toHaveBeenCalledWith(getContextKey(contextId));
    });
  });

  describe("POST /api/lesson/ai-mentor/avatar", () => {
    it("stores the uploaded avatar of the AI mentor", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(1);
      const lesson = await arrangeAiMentorLesson(chapterId, null);
      const avatar = await createPngUploadFixture();

      await sendAs(author, request(app.getHttpServer()).post("/api/lesson/ai-mentor/avatar"))
        .field("lessonId", lesson.id)
        .attach("file", avatar.body, {
          filename: avatar.filename,
          contentType: avatar.contentType,
        })
        .expect(201);

      expect(await findAiMentorAvatarReference(lesson.id)).toBe(UPLOADED_FILE_KEY);
    });

    it("removes the avatar when no file is sent", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(1);
      const lesson = await arrangeAiMentorLesson(chapterId, AI_MENTOR_AVATAR_REFERENCE);

      await sendAs(author, request(app.getHttpServer()).post("/api/lesson/ai-mentor/avatar"))
        .field("lessonId", lesson.id)
        .expect(201);

      expect(await findAiMentorAvatarReference(lesson.id)).toBeNull();
    });
  });

  describe("PATCH /api/lesson/beta-update-lesson - live training lessons", () => {
    it("renames a live training lesson", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(1);
      const lesson = await arrangeTypedLesson(chapterId, LESSON_TYPES.LIVE_TRAINING);

      await sendAs(
        author,
        request(app.getHttpServer())
          .patch("/api/lesson/beta-update-lesson")
          .query({ id: lesson.id }),
      )
        .send({ title: RENAMED_LESSON_TITLE, language: SUPPORTED_LANGUAGES.EN })
        .expect(200);

      expect(await helpers.findChapterLessons(chapterId)).toEqual([
        expect.objectContaining({ id: lesson.id, title: { en: RENAMED_LESSON_TITLE } }),
      ]);
    });

    it("rejects changing anything but the title of a live training lesson", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(1);
      const lesson = await arrangeTypedLesson(chapterId, LESSON_TYPES.LIVE_TRAINING);

      const response = await sendAs(
        author,
        request(app.getHttpServer())
          .patch("/api/lesson/beta-update-lesson")
          .query({ id: lesson.id }),
      )
        .send({
          title: RENAMED_LESSON_TITLE,
          description: "<p>Agenda</p>",
          language: SUPPORTED_LANGUAGES.EN,
        })
        .expect(400);

      expect(response.body).toMatchObject({
        message: "liveTraining.errors.lessonOnlyTitleEditable",
      });
    });
  });
});
