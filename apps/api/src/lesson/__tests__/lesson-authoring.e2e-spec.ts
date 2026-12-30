import { randomUUID } from "node:crypto";

import { faker } from "@faker-js/faker";
import {
  ASSESSMENT_QUESTION_TYPES,
  LESSON_TYPES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { asc, eq, ne } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { FileService } from "src/file/file.service";
import { OUTBOX_STATUSES } from "src/outbox/outbox.types";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  assessmentQuestionChoiceOptions,
  assessmentQuestionMatchingPairs,
  assessmentQuestionTrueFalseStatements,
  assessmentQuestions,
  chapters,
  courseVersions,
  assessments,
  lessons,
  outboxEvents,
  resourceEntity,
  resources,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import {
  LESSON_TABLES,
  createCacheManagerMock,
  createFileServiceMock,
  createLessonHelpers,
  resetCacheManagerMock,
  resetFileServiceMock,
} from "../../../test/helpers/lesson";
import { truncateTables } from "../../../test/helpers/test-helpers";
import { dispatchOutbox } from "../../../test/helpers/wait-for-outbox";

import {
  ADDED_EMBED_URL,
  CONTENT_LESSON_BODY,
  EMBED_URL,
  INSECURE_EMBED_URL,
  LESSON_CREATION_REJECTIONS,
  LESSON_CREATION_REJECTION_CASES,
  QUIZ_LESSON_BODY,
  TOO_LONG_LESSON_TITLE,
  UPDATED_EMBED_URL,
} from "./lesson-authoring.scenarios";

import type { LessonCreationRejection } from "./lesson-authoring.scenarios";
import type { InlineLesson } from "../lesson.schema";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

describe("Lesson authoring (e2e)", () => {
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

  const findLessonResources = (lessonId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          reference: resources.reference,
          metadata: resources.metadata,
          archived: resources.archived,
        })
        .from(resources)
        .innerJoin(resourceEntity, eq(resourceEntity.resourceId, resources.id))
        .where(eq(resourceEntity.entityId, lessonId))
        .orderBy(asc(resources.reference)),
    );

  const sendAs = (author: SignedInUser, pendingRequest: request.Test) =>
    pendingRequest.set("Cookie", author.cookies);

  const findRevisions = (chapterId: UUIDType) =>
    runInTenant(() =>
      db
        .select({ id: lessons.id, revision: lessons.contentRevision })
        .from(lessons)
        .where(eq(lessons.chapterId, chapterId))
        .orderBy(asc(lessons.id)),
    );

  describe("POST /api/lesson/beta-create-lesson", () => {
    it("appends a content lesson to the chapter and counts it", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(1);
      const [existingLesson] = await helpers.arrangeChapterLessons(chapterId, 1);

      const response = await sendAs(
        author,
        request(app.getHttpServer()).post("/api/lesson/beta-create-lesson"),
      )
        .send({ ...CONTENT_LESSON_BODY, chapterId })
        .expect(201);

      expect(await helpers.findChapterLessons(chapterId)).toEqual([
        expect.objectContaining({ id: existingLesson.id, displayOrder: 1 }),
        {
          id: response.body.data.id,
          type: LESSON_TYPES.CONTENT,
          title: { en: CONTENT_LESSON_BODY.title },
          description: { en: expect.stringContaining("Welcome to the course.") },
          displayOrder: 2,
        },
      ]);
      expect(await helpers.findChapterLessonCount(chapterId)).toBe(2);
    });

    const arrangeRejectedCreation = (rejection: LessonCreationRejection) =>
      match(rejection)
        .with(LESSON_CREATION_REJECTIONS.OTHER_AUTHOR, async () => {
          const { chapterId } = await helpers.arrangeAuthorChapter();
          const otherAuthor = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

          return { author: otherAuthor, body: { ...CONTENT_LESSON_BODY, chapterId } };
        })
        .with(LESSON_CREATION_REJECTIONS.TITLE_TOO_LONG, async () => {
          const { author, chapterId } = await helpers.arrangeAuthorChapter();

          return {
            author,
            body: { ...CONTENT_LESSON_BODY, chapterId, title: TOO_LONG_LESSON_TITLE },
          };
        })
        .with(LESSON_CREATION_REJECTIONS.MISSING_CHAPTER, async () => {
          const { author } = await helpers.arrangeAuthorChapter();

          return { author, body: { ...CONTENT_LESSON_BODY, chapterId: faker.string.uuid() } };
        })
        .exhaustive();

    it.each(LESSON_CREATION_REJECTION_CASES)(
      "rejects with $expectedStatus when $rejection",
      async ({ rejection, expectedStatus, expectedMessage }) => {
        const { author, body } = await arrangeRejectedCreation(rejection);

        const response = await sendAs(
          author,
          request(app.getHttpServer()).post("/api/lesson/beta-create-lesson"),
        )
          .send(body)
          .expect(expectedStatus);

        expect(response.body).toMatchObject({ message: expectedMessage });
      },
    );
  });

  describe("lesson events", () => {
    const findUndeliveredEventTypes = async () =>
      (
        await dbAdmin
          .select({ eventType: outboxEvents.eventType })
          .from(outboxEvents)
          .where(ne(outboxEvents.status, OUTBOX_STATUSES.PUBLISHED))
      ).map(({ eventType }) => eventType);

    const findLessonDurationEstimates = (lessonId: UUIDType) =>
      runInTenant(async () => {
        const [lesson] = await db
          .select({ durationEstimates: lessons.durationEstimates })
          .from(lessons)
          .where(eq(lessons.id, lessonId));

        return lesson?.durationEstimates;
      });

    it("delivers lesson events and estimates the new lesson's duration", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();
      const created = await sendAs(
        author,
        request(app.getHttpServer()).post("/api/lesson/beta-create-lesson"),
      )
        .send({ ...CONTENT_LESSON_BODY, chapterId })
        .expect(201);
      const lessonId: UUIDType = created.body.data.id;
      await sendAs(
        author,
        request(app.getHttpServer())
          .patch("/api/lesson/beta-update-lesson")
          .query({ id: lessonId }),
      )
        .send({ title: "Renamed lesson", language: SUPPORTED_LANGUAGES.EN })
        .expect(200);

      await dispatchOutbox(app);

      expect(await findUndeliveredEventTypes()).toEqual([]);
      expect(await findLessonDurationEstimates(lessonId)).not.toEqual({});
    });

    it("delivers the deletion event of a removed lesson", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(1);
      const [lesson] = await helpers.arrangeChapterLessons(chapterId, 1);

      await sendAs(author, request(app.getHttpServer()).delete("/api/lesson"))
        .query({ lessonId: lesson.id })
        .expect(200);
      await dispatchOutbox(app);

      expect(await findUndeliveredEventTypes()).toEqual([]);
      expect(await helpers.findChapterLessons(chapterId)).toEqual([]);
    });
  });

  describe("inline lesson authoring", () => {
    const read = (author: SignedInUser, id: string) =>
      sendAs(
        author,
        request(app.getHttpServer())
          .get(`/api/lesson/${id}/inline-content`)
          .query({ language: SUPPORTED_LANGUAGES.EN }),
      );
    const save = (author: SignedInUser, base: InlineLesson, fields: object) =>
      sendAs(
        author,
        request(app.getHttpServer()).patch(`/api/lesson/${base.id}/inline-content`),
      ).send({
        courseVersionId: base.courseVersionId,
        versionMinor: base.versionMinor,
        expectedRevision: base.revision,
        language: base.language,
        ...fields,
      });

    const setup = async () => {
      const { author, chapterId, courseId } = await helpers.arrangeAuthorChapter(1);
      const [lesson] = await helpers.arrangeChapterLessons(chapterId, 1);
      const response = await read(author, lesson.id).expect(200);
      return { author, courseId, base: response.body.data as InlineLesson };
    };

    it("accepts only one concurrent save per revision and keeps unchanged fields", async () => {
      const { author, base } = await setup();
      const responses = await Promise.all(
        ["First author", "Second author"].map((title) => save(author, base, { title })),
      );
      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
      const saved = responses.find((response) => response.status === 200)?.body.data;
      expect(saved).toMatchObject({ revision: base.revision + 1, description: base.description });
      expect((await read(author, base.id).expect(200)).body.data).toEqual(saved);
      await sendAs(
        author,
        request(app.getHttpServer()).patch("/api/lesson/beta-update-lesson").query({ id: base.id }),
      )
        .send({ language: base.language, expectedRevision: base.revision, title: "Stale admin" })
        .expect(409);
      await dispatchOutbox(app);
    });

    it("checks ownership, locale, write fields and rich text sanitization", async () => {
      const { author, base } = await setup();
      const other = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      await read(other, base.id).expect(403);
      await save(other, base, { title: "Not mine" }).expect(403);
      await save(author, base, {
        language: SUPPORTED_LANGUAGES.PL,
        title: "Invalid language",
      }).expect(400);
      await save(author, base, { title: "  " }).expect(400);
      await save(author, base, { chapterId: faker.string.uuid() }).expect(400);
      await save(author, base, { versionMinor: null, title: "Wrong lifecycle" }).expect(409);
      const blockId = faker.string.uuid();
      const result = await save(author, base, {
        description: `<p data-authoring-block-id="${blockId}">Text</p><script>bad()</script>`,
      }).expect(200);
      expect(result.body.data.description).toContain("Text");
      expect(result.body.data.description).toContain(blockId);
      expect(result.body.data.description).not.toContain("<script");
      expect(result.body.data.title).toEqual(base.title);
    });

    it("rejects ambiguous block targets and assigns IDs to new blocks without bumping a no-op", async () => {
      const { author, base } = await setup();
      const block = `<p data-authoring-block-id="${faker.string.uuid()}">One</p>`;
      await save(author, base, { description: block + block }).expect(400);
      await save(author, base, {
        description: '<p data-authoring-block-id="broken">Two</p>',
      }).expect(400);
      const changed = (
        await save(author, base, { description: "<p>First</p><p>Second</p>" }).expect(200)
      ).body.data;
      expect(changed.description.match(/data-authoring-block-id=/g)).toHaveLength(2);
      const unchanged = await save(author, changed, { title: changed.title }).expect(200);
      expect(unchanged.body.data).toEqual(changed);
      const cleared = await save(author, changed, { description: "" }).expect(200);
      expect(cleared.body.data.description).toBe("");
      expect((await read(author, base.id).expect(200)).body.data.description).toBe("");
    });

    it("keeps translations independent and rejects a stale localized document after a legacy update", async () => {
      const { author, base, courseId } = await setup();
      await sendAs(
        author,
        request(app.getHttpServer())
          .post(`/api/course/beta-create-language/${courseId}`)
          .query({ language: SUPPORTED_LANGUAGES.PL }),
      ).expect(201);
      const localized = (
        await sendAs(
          author,
          request(app.getHttpServer())
            .get(`/api/lesson/${base.id}/inline-content`)
            .query({ language: SUPPORTED_LANGUAGES.PL }),
        ).expect(200)
      ).body.data;
      const translated = await save(author, localized, {
        title: "Lekcja",
        description: "<p>Treść</p>",
      }).expect(200);
      expect(translated.body.data.title).toBe("Lekcja");
      const english = (await read(author, base.id).expect(200)).body.data;
      expect(english).toMatchObject({ title: base.title, description: base.description });
      await sendAs(
        author,
        request(app.getHttpServer()).patch("/api/lesson/beta-update-lesson").query({ id: base.id }),
      )
        .send({
          language: base.language,
          title: "Legacy update",
          expectedRevision: english.revision,
        })
        .expect(200);
      const stale = await save(author, translated.body.data, { title: "Stale title" }).expect(409);
      expect(stale.body.message).toBe("studentLessonView.inline.conflict");
      expect((await read(author, base.id).expect(200)).body.data.title).toBe("Legacy update");
    });

    it("does not start an empty draft from a different publication after a delayed edit", async () => {
      const { author, courseId, base } = await setup();
      const versions = `/api/course/${courseId}/versions`;
      const start = (expectedVersionId: string, expectedVersionMinor: number) =>
        sendAs(author, request(app.getHttpServer()).post(`${versions}/draft`)).query({
          expectedVersionId,
          expectedVersionMinor,
        });

      await start(faker.string.uuid(), 0).expect(409);
      await start(base.courseVersionId, 1).expect(409);
      const unchanged = await sendAs(author, request(app.getHttpServer()).get(versions)).expect(
        200,
      );
      expect(unchanged.body.data.draft).toBeNull();

      const created = await start(base.courseVersionId, 0).expect(201);
      const joined = await start(base.courseVersionId, 0).expect(201);
      expect(joined.body.data.draft.id).toBe(created.body.data.draft.id);
    });

    it("refuses a discarded draft even after a replacement draft has been created", async () => {
      const { author, courseId, base } = await setup();
      const draftUrl = `/api/course/${courseId}/versions/draft`;
      await sendAs(author, request(app.getHttpServer()).post(draftUrl)).expect(201);
      const discarded = (await read(author, base.id).expect(200)).body.data;
      await sendAs(author, request(app.getHttpServer()).delete(draftUrl)).expect(200);
      await sendAs(author, request(app.getHttpServer()).post(draftUrl)).expect(201);
      await save(author, discarded, { title: "From discarded draft" }).expect(404);
      const replacement = (await read(author, base.id).expect(200)).body.data;
      expect(replacement.courseVersionId).not.toBe(discarded.courseVersionId);
      expect(replacement.title).toBe(base.title);
    });

    it("invalidates old snapshots when a wording publication retains the lesson and version UUIDs", async () => {
      const { author, courseId, base } = await setup();
      const draftUrl = `/api/course/${courseId}/versions/draft`;
      await sendAs(author, request(app.getHttpServer()).post(draftUrl)).expect(201);
      const draft = (await read(author, base.id).expect(200)).body.data;
      await save(author, draft, { title: "Wording change" }).expect(200);
      await sendAs(author, request(app.getHttpServer()).post(`${draftUrl}/publish-wording`)).expect(
        201,
      );
      const latest = (await read(author, base.id).expect(200)).body.data;
      expect(latest).toMatchObject({
        id: base.id,
        courseVersionId: base.courseVersionId,
        versionMinor: 1,
        title: "Wording change",
      });
      await save(author, latest, { versionMinor: base.versionMinor, title: "Old wording" }).expect(
        409,
      );
    });

    it("resolves the draft copy and refuses a late write after it becomes published", async () => {
      const { author, base, courseId } = await setup();
      const draftUrl = `/api/course/${courseId}/versions/draft`;
      await sendAs(author, request(app.getHttpServer()).post(draftUrl)).expect(201);
      const draft: InlineLesson = (await read(author, base.id).expect(200)).body.data;
      expect(draft.id).not.toEqual(base.id);
      expect(draft.versionMinor).toBeNull();
      await save(author, base, { title: "Wrong copy" }).expect(409);
      const changed = await save(author, draft, {
        description: "<p>New text</p><p>Another block</p>",
      }).expect(200);
      await sendAs(author, request(app.getHttpServer()).post(`${draftUrl}/publish`)).expect(201);
      await save(author, changed.body.data, { title: "Late draft write" }).expect(409);
      await read(author, base.id).expect(404);
    });
  });

  describe("PATCH /api/lesson/beta-update-lesson", () => {
    const updateLesson = (author: SignedInUser, lessonId: UUIDType, body: object) =>
      sendAs(
        author,
        request(app.getHttpServer())
          .patch("/api/lesson/beta-update-lesson")
          .query({ id: lessonId }),
      ).send(body);

    it("updates the title and description in the base language", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(1);
      const [lesson] = await helpers.arrangeChapterLessons(chapterId, 1);

      await updateLesson(author, lesson.id, {
        title: "Renamed lesson",
        description: "Updated content",
        language: SUPPORTED_LANGUAGES.EN,
      }).expect(200);

      expect(await helpers.findChapterLessons(chapterId)).toEqual([
        expect.objectContaining({
          title: { en: "Renamed lesson" },
          description: { en: expect.stringContaining("Updated content") },
        }),
      ]);
    });

    it("rejects a language the course does not offer", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(1);
      const [lesson] = await helpers.arrangeChapterLessons(chapterId, 1);

      const response = await updateLesson(author, lesson.id, {
        title: "Lekcja",
        language: SUPPORTED_LANGUAGES.PL,
      }).expect(400);

      expect(response.body).toMatchObject({
        message: "adminCourseView.toast.languageNotSupported",
      });
    });
  });

  describe("PATCH /api/lesson/update-lesson-display-order", () => {
    it("moves the lesson and shifts the lessons in between", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter(3);
      const [first, second, third] = await helpers.arrangeChapterLessons(chapterId, 3);
      const revisions = await findRevisions(chapterId);

      await sendAs(
        author,
        request(app.getHttpServer()).patch("/api/lesson/update-lesson-display-order"),
      )
        .send({ lessonId: third.id, displayOrder: 1 })
        .expect(200);

      expect(await findRevisions(chapterId)).toEqual(revisions);
      expect(
        (await helpers.findChapterLessons(chapterId)).map(({ id, displayOrder }) => ({
          id,
          displayOrder,
        })),
      ).toEqual([
        { id: third.id, displayOrder: 1 },
        { id: first.id, displayOrder: 2 },
        { id: second.id, displayOrder: 3 },
      ]);
    });
  });

  describe("quiz lessons", () => {
    const singleChoiceQuestion = (title: string) => ({
      type: ASSESSMENT_QUESTION_TYPES.SINGLE_CHOICE,
      title,
      options: [
        { optionText: "Yes", isCorrect: true, displayOrder: 1 },
        { optionText: "No", isCorrect: false, displayOrder: 2 },
      ],
    });

    const createQuizLesson = (author: SignedInUser, body: object) =>
      sendAs(author, request(app.getHttpServer()).post("/api/lesson/beta-create-lesson/quiz")).send(
        body,
      );

    const findQuizQuestionTitles = (lessonId: UUIDType) =>
      runInTenant(async () =>
        (
          await db
            .select({ title: assessmentQuestions.title })
            .from(assessmentQuestions)
            .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
            .where(eq(assessments.lessonId, lessonId))
            .orderBy(asc(assessmentQuestions.displayOrder))
        ).map(({ title }) => title),
      );

    it("checks the chapter lifecycle and serializes simultaneous quiz changes", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();
      const [version] = await runInTenant(() =>
        db
          .select({ courseVersionId: chapters.courseVersionId, versionMinor: courseVersions.minor })
          .from(chapters)
          .innerJoin(courseVersions, eq(chapters.courseVersionId, courseVersions.id))
          .where(eq(chapters.id, chapterId)),
      );
      const questions = [singleChoiceQuestion("Ready?")];
      await createQuizLesson(author, {
        ...QUIZ_LESSON_BODY,
        chapterId,
        questions,
        writeGuard: { ...version, courseVersionId: randomUUID() },
      }).expect(409);
      expect(await helpers.findChapterLessonCount(chapterId)).toBe(0);
      const created = await createQuizLesson(author, {
        ...QUIZ_LESSON_BODY,
        chapterId,
        questions,
        writeGuard: version,
      }).expect(201);
      const lessonId = created.body.data.id;
      const [original] = await runInTenant(() =>
        db
          .select({ revision: lessons.contentRevision })
          .from(lessons)
          .where(eq(lessons.id, lessonId)),
      );
      const update = (title: string, revision: number) =>
        sendAs(
          author,
          request(app.getHttpServer())
            .patch("/api/lesson/beta-update-lesson/quiz")
            .query({ id: lessonId }),
        ).send({
          language: SUPPORTED_LANGUAGES.EN,
          questions: [singleChoiceQuestion(title)],
          writeGuard: { ...version, expectedRevision: revision },
        });
      const responses = await Promise.all(
        ["First answer?", "Second answer?"].map((title) => update(title, original.revision)),
      );
      expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
      const saved = responses.find(({ status }) => status === 200)?.body.data;
      expect(saved.revision).toBe(original.revision + 1);
      expect(responses.find(({ status }) => status === 409)?.body.message).toBe(
        "studentLessonView.inline.conflict",
      );
      await update("Third answer?", saved.revision).expect(200);
      expect(await findQuizQuestionTitles(lessonId)).toEqual([{ en: "Third answer?" }]);

      const stale = await sendAs(
        author,
        request(app.getHttpServer())
          .patch("/api/lesson/beta-update-lesson/quiz")
          .query({ id: lessonId }),
      )
        .send({
          language: SUPPORTED_LANGUAGES.EN,
          questions: [singleChoiceQuestion("From the curriculum?")],
          expectedRevision: saved.revision,
        })
        .expect(409);
      expect(stale.body.message).toBe("studentLessonView.inline.conflict");
      expect(await findQuizQuestionTitles(lessonId)).toEqual([{ en: "Third answer?" }]);
    });

    it("reorders questions and answers while keeping feedback attached to the original rows", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();
      const questions = [
        ASSESSMENT_QUESTION_TYPES.SINGLE_CHOICE,
        ASSESSMENT_QUESTION_TYPES.TRUE_OR_FALSE,
        ASSESSMENT_QUESTION_TYPES.MATCHING,
      ].map((type, questionIndex) => ({
        id: randomUUID(),
        title: `Question ${questionIndex + 1}`,
        type,
        displayOrder: questionIndex + 1,
        options: ["Red", "Blue"].map((optionText, index) => ({
          id: randomUUID(),
          displayOrder: index + 1,
          isCorrect: index === 0 || type === ASSESSMENT_QUESTION_TYPES.MATCHING,
          optionText,
          feedback: `Why ${optionText}${questionIndex}`,
          ...(type === ASSESSMENT_QUESTION_TYPES.MATCHING && { matchedWord: `Color ${index}` }),
        })),
      }));
      const created = await createQuizLesson(author, {
        ...QUIZ_LESSON_BODY,
        chapterId,
        questions,
      }).expect(201);
      const id = created.body.data.id;
      const reordered = questions.toReversed().map((question, index) => ({
        ...question,
        displayOrder: index + 1,
        options: question.options
          .toReversed()
          .map((option, position) => ({ ...option, displayOrder: position + 1 })),
      }));
      await sendAs(
        author,
        request(app.getHttpServer()).patch("/api/lesson/beta-update-lesson/quiz").query({ id }),
      )
        .send({ ...QUIZ_LESSON_BODY, language: SUPPORTED_LANGUAGES.EN, questions: reordered })
        .expect(200);
      expect(await findQuizQuestionTitles(id)).toEqual(
        reordered.map(({ title }) => ({ en: title })),
      );
      const rows = await runInTenant(async () => [
        ...(await db.select().from(assessmentQuestionChoiceOptions)),
        ...(await db.select().from(assessmentQuestionTrueFalseStatements)),
        ...(await db.select().from(assessmentQuestionMatchingPairs)),
      ]);
      for (const option of reordered.flatMap(({ options }) => options)) {
        expect(rows.find(({ id }) => id === option.id)).toMatchObject({
          feedback: option.feedback,
          displayOrder: option.displayOrder,
        });
      }
    });

    it("creates a quiz lesson with its questions", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();

      const response = await createQuizLesson(author, {
        ...QUIZ_LESSON_BODY,
        chapterId,
        questions: [singleChoiceQuestion("Ready?")],
      }).expect(201);

      expect(await findQuizQuestionTitles(response.body.data.id)).toEqual([{ en: "Ready?" }]);
      expect(await helpers.findChapterLessonCount(chapterId)).toBe(1);
    });

    it("rejects a quiz lesson without questions", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();

      const response = await createQuizLesson(author, {
        ...QUIZ_LESSON_BODY,
        chapterId,
        questions: [],
      }).expect(400);

      expect(response.body).toMatchObject({
        message: "adminCourseView.errors.lesson.questionsRequired",
      });
    });

    it("replaces the questions of an existing quiz lesson", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();
      const created = await createQuizLesson(author, {
        ...QUIZ_LESSON_BODY,
        chapterId,
        questions: [singleChoiceQuestion("Ready?")],
      }).expect(201);

      await sendAs(
        author,
        request(app.getHttpServer())
          .patch("/api/lesson/beta-update-lesson/quiz")
          .query({ id: created.body.data.id }),
      )
        .send({
          ...QUIZ_LESSON_BODY,
          title: "Updated quiz",
          language: SUPPORTED_LANGUAGES.EN,
          questions: [singleChoiceQuestion("Still ready?")],
        })
        .expect(200);

      expect(await findQuizQuestionTitles(created.body.data.id)).toEqual([{ en: "Still ready?" }]);
      expect(await helpers.findChapterLessons(chapterId)).toEqual([
        expect.objectContaining({ title: { en: "Updated quiz" } }),
      ]);
    });
  });

  describe("embed lessons", () => {
    const createEmbedLesson = (author: SignedInUser, chapterId: UUIDType, fileUrl: string) =>
      sendAs(author, request(app.getHttpServer()).post("/api/lesson/create-lesson/embed")).send({
        title: "Embedded tool",
        type: LESSON_TYPES.EMBED,
        chapterId,
        resources: [{ fileUrl, allowFullscreen: true }],
      });

    it("creates an embed lesson with its embedded resources", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();

      await createEmbedLesson(author, chapterId, EMBED_URL).expect(201);
      const [lesson] = await helpers.findChapterLessons(chapterId);

      expect(lesson).toMatchObject({ type: LESSON_TYPES.EMBED, title: { en: "Embedded tool" } });
      expect(await findLessonResources(lesson.id)).toEqual([
        { reference: EMBED_URL, metadata: { allowFullscreen: true }, archived: false },
      ]);
    });

    it("rejects embedded resources that are not served over https", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();

      const response = await createEmbedLesson(author, chapterId, INSECURE_EMBED_URL).expect(400);

      expect(response.body).toMatchObject({
        message: "adminCourseView.curriculum.lesson.validation.sourceUrlInvalid",
      });
    });

    it("updates kept resources, adds new ones and removes the rest", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();
      await createEmbedLesson(author, chapterId, EMBED_URL).expect(201);
      const [lesson] = await helpers.findChapterLessons(chapterId);
      const [keptResourceEntity] = await runInTenant(() =>
        db
          .select({ resourceId: resourceEntity.resourceId })
          .from(resourceEntity)
          .where(eq(resourceEntity.entityId, lesson.id)),
      );

      await sendAs(
        author,
        request(app.getHttpServer()).patch(`/api/lesson/update-lesson/embed/${lesson.id}`),
      )
        .send({
          title: "Embedded tool v2",
          type: LESSON_TYPES.EMBED,
          lessonId: lesson.id,
          language: SUPPORTED_LANGUAGES.EN,
          resources: [
            { id: keptResourceEntity.resourceId, fileUrl: UPDATED_EMBED_URL },
            { fileUrl: ADDED_EMBED_URL, allowFullscreen: true },
          ],
        })
        .expect(200);

      expect(await findLessonResources(lesson.id)).toEqual([
        { reference: ADDED_EMBED_URL, metadata: { allowFullscreen: true }, archived: false },
        { reference: UPDATED_EMBED_URL, metadata: { allowFullscreen: false }, archived: false },
      ]);
    });

    it("refuses an update based on an earlier revision", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();
      await createEmbedLesson(author, chapterId, EMBED_URL).expect(201);
      const [{ id: lessonId, revision }] = await findRevisions(chapterId);
      const update = (fileUrl: string) =>
        sendAs(
          author,
          request(app.getHttpServer()).patch(`/api/lesson/update-lesson/embed/${lessonId}`),
        ).send({
          title: "Embedded tool",
          type: LESSON_TYPES.EMBED,
          lessonId,
          language: SUPPORTED_LANGUAGES.EN,
          expectedRevision: revision,
          resources: [{ fileUrl }],
        });

      await update(UPDATED_EMBED_URL).expect(200);
      const stale = await update(ADDED_EMBED_URL).expect(409);

      expect(stale.body.message).toBe("studentLessonView.inline.conflict");
      expect((await findLessonResources(lessonId)).map(({ reference }) => reference)).not.toContain(
        ADDED_EMBED_URL,
      );
    });

    it("archives every resource when the update sends none", async () => {
      const { author, chapterId } = await helpers.arrangeAuthorChapter();
      await createEmbedLesson(author, chapterId, EMBED_URL).expect(201);
      const [lesson] = await helpers.findChapterLessons(chapterId);

      await sendAs(
        author,
        request(app.getHttpServer()).patch(`/api/lesson/update-lesson/embed/${lesson.id}`),
      )
        .send({
          title: "Embedded tool",
          type: LESSON_TYPES.EMBED,
          lessonId: lesson.id,
          language: SUPPORTED_LANGUAGES.EN,
          resources: [],
        })
        .expect(200);

      expect(await findLessonResources(lesson.id)).toEqual([
        { reference: EMBED_URL, metadata: { allowFullscreen: true }, archived: true },
      ]);
    });
  });

  describe("GET /api/lesson/all", () => {
    it("lists the lessons of the enrolled courses matching the filters", async () => {
      const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const student = await helpers.arrangeSignedInStudent();
      const course = await helpers.arrangeCourse({ authorId: author.id });
      const otherCourse = await helpers.arrangeCourse({ authorId: author.id });
      const chapter = await helpers.arrangeChapter(course.id);
      const otherChapter = await helpers.arrangeChapter(otherCourse.id);
      const matchingLesson = await helpers.arrangeLesson(chapter.id, {
        title: { en: "Negotiation basics" },
        description: { en: "<p>Opening offers</p>" },
      });
      await helpers.arrangeLesson(chapter.id, { title: { en: "Closing" }, displayOrder: 2 });
      await helpers.arrangeLesson(otherChapter.id, { title: { en: "Negotiation advanced" } });
      await helpers.arrangeEnrollment(student.user.id, course.id);

      const response = await sendAs(student, request(app.getHttpServer()).get("/api/lesson/all"))
        .query({
          title: "Negotiation",
          description: "offers",
          lessonCompleted: "false",
          language: SUPPORTED_LANGUAGES.EN,
        })
        .expect(200);

      expect(response.body.data).toEqual([
        expect.objectContaining({
          id: matchingLesson.id,
          title: "Negotiation basics",
          courseId: course.id,
          lessonCompleted: false,
        }),
      ]);
    });

    it("lists only the content creator's own course lessons", async () => {
      const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const otherAuthor = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const ownCourse = await helpers.arrangeCourse({ authorId: author.user.id });
      const otherCourse = await helpers.arrangeCourse({ authorId: otherAuthor.id });
      const ownLesson = await helpers.arrangeLesson(
        (await helpers.arrangeChapter(ownCourse.id)).id,
      );
      await helpers.arrangeLesson((await helpers.arrangeChapter(otherCourse.id)).id);

      const response = await sendAs(author, request(app.getHttpServer()).get("/api/lesson/all"))
        .query({
          title: "",
          description: "",
          lessonCompleted: "",
          language: SUPPORTED_LANGUAGES.EN,
        })
        .expect(200);

      expect(response.body.data).toEqual([expect.objectContaining({ id: ownLesson.id })]);
    });
  });
});
