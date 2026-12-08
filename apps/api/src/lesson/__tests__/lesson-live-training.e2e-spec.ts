import { LESSON_TYPES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { asc, eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { FileService } from "src/file/file.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { liveLessons } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createLiveTrainingFactory } from "../../../test/factory/live-training.factory";
import {
  LESSON_TABLES,
  createCacheManagerMock,
  createFileServiceMock,
  createLessonHelpers,
  resetCacheManagerMock,
  resetFileServiceMock,
} from "../../../test/helpers/lesson";
import { getFutureScheduleStep } from "../../../test/helpers/live-training";
import { truncateTables } from "../../../test/helpers/test-helpers";

import {
  LIVE_LESSON_ATTACHMENT_REJECTIONS,
  LIVE_LESSON_ATTACHMENT_REJECTION_CASES,
  LIVE_LESSON_CREATION_REJECTIONS,
  LIVE_LESSON_CREATION_REJECTION_CASES,
  LIVE_LESSON_TITLE,
  OFFLINE_LIVE_TRAINING,
  TRANSLATED_LIVE_LESSON_TITLE,
} from "./lesson-live-training.scenarios";

import type {
  LiveLessonAttachmentRejection,
  LiveLessonCreationRejection,
} from "./lesson-live-training.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

const LIVE_TRAINING_TABLES: Parameters<typeof truncateTables>[1] = [
  "live_lessons",
  "live_training_links",
  "live_training_members",
  "live_trainings",
  "calendar_events",
  "user_announcements",
  "announcements",
  ...LESSON_TABLES,
];

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

const buildLiveTraining = () => ({
  ...OFFLINE_LIVE_TRAINING,
  startsAt: getFutureScheduleStep(60),
  endsAt: getFutureScheduleStep(120),
});

describe("Live training lessons (e2e)", () => {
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
    await truncateTables(dbAdmin, LIVE_TRAINING_TABLES);
    resetFileServiceMock(fileServiceMock);
    resetCacheManagerMock(cacheManagerMock);
    await helpers.arrangeGlobalSettings();
    await helpers.updateGlobalSetting("calendarEnabled", true);
    await helpers.updateGlobalSetting("liveTrainingEnabled", true);
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, LIVE_TRAINING_TABLES);
  });

  const sendAs = (actor: SignedInUser, pendingRequest: request.Test) =>
    pendingRequest.set("Cookie", actor.cookies);

  /** Seeds a scheduled live training that is not linked to any course yet. */
  const arrangeScheduledLiveTraining = async (organizer: SignedInUser) => {
    const liveTraining = await runInTenant(() =>
      createLiveTrainingFactory(db).create({ authorId: organizer.user.id }),
    );

    return liveTraining.id;
  };

  const createLiveLesson = (actor: SignedInUser, body: object) =>
    sendAs(actor, request(app.getHttpServer()).post("/api/lesson/beta-create-lesson/live")).send(
      body,
    );

  const attachLiveTraining = (actor: SignedInUser, lessonId: UUIDType, body: object) =>
    sendAs(actor, request(app.getHttpServer()).patch(`/api/lesson/${lessonId}/live-training`)).send(
      body,
    );

  const findLessonLiveTrainings = (lessonId: UUIDType) =>
    runInTenant(() =>
      db
        .select({ liveTrainingId: liveLessons.liveTrainingId, language: liveLessons.language })
        .from(liveLessons)
        .where(eq(liveLessons.lessonId, lessonId))
        .orderBy(asc(liveLessons.language)),
    );

  describe("POST /api/lesson/beta-create-lesson/live", () => {
    it("appends a live lesson that schedules a new live training for the course", async () => {
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const { chapterId } = await helpers.arrangeAuthoredChapter(admin);

      const response = await createLiveLesson(admin, {
        title: LIVE_LESSON_TITLE,
        chapterId,
        language: SUPPORTED_LANGUAGES.EN,
        liveTraining: buildLiveTraining(),
      }).expect(201);

      const { id: lessonId, liveTrainingId } = response.body.data;
      expect(await helpers.findChapterLessons(chapterId)).toEqual([
        {
          id: lessonId,
          type: LESSON_TYPES.LIVE_TRAINING,
          title: { en: LIVE_LESSON_TITLE },
          description: null,
          displayOrder: 1,
        },
      ]);
      expect(await findLessonLiveTrainings(lessonId)).toEqual([
        { liveTrainingId, language: SUPPORTED_LANGUAGES.EN },
      ]);
      expect(await helpers.findChapterLessonCount(chapterId)).toBe(1);
    });

    it("lets a course author link an already scheduled live training", async () => {
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const { chapterId } = await helpers.arrangeAuthoredChapter(author);
      const liveTrainingId = await arrangeScheduledLiveTraining(admin);

      const response = await createLiveLesson(author, {
        title: LIVE_LESSON_TITLE,
        chapterId,
        language: SUPPORTED_LANGUAGES.EN,
        liveTrainingId,
      }).expect(201);

      expect(response.body.data).toMatchObject({ liveTrainingId });
      expect(await findLessonLiveTrainings(response.body.data.id)).toEqual([
        { liveTrainingId, language: SUPPORTED_LANGUAGES.EN },
      ]);
    });

    const arrangeRejectedCreation = (rejection: LiveLessonCreationRejection) =>
      match(rejection)
        .with(LIVE_LESSON_CREATION_REJECTIONS.BOTH_LINK_MODES, async () => {
          const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
          const { chapterId } = await helpers.arrangeAuthoredChapter(admin);
          const liveTrainingId = await arrangeScheduledLiveTraining(admin);

          return {
            actor: admin,
            chapterId,
            body: {
              language: SUPPORTED_LANGUAGES.EN,
              liveTraining: buildLiveTraining(),
              liveTrainingId,
            },
          };
        })
        .with(LIVE_LESSON_CREATION_REJECTIONS.NO_LINK_MODE, async () => {
          const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
          const { chapterId } = await helpers.arrangeAuthoredChapter(admin);

          return { actor: admin, chapterId, body: { language: SUPPORTED_LANGUAGES.EN } };
        })
        .with(LIVE_LESSON_CREATION_REJECTIONS.UNSUPPORTED_LANGUAGE, async () => {
          const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
          const { chapterId } = await helpers.arrangeAuthoredChapter(admin);

          return {
            actor: admin,
            chapterId,
            body: { language: SUPPORTED_LANGUAGES.PL, liveTraining: buildLiveTraining() },
          };
        })
        .with(LIVE_LESSON_CREATION_REJECTIONS.TRANSLATION_LANGUAGE, async () => {
          const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
          const { chapterId } = await helpers.arrangeAuthoredChapter(admin, {
            availableLocales: [SUPPORTED_LANGUAGES.EN, SUPPORTED_LANGUAGES.PL],
          });

          return {
            actor: admin,
            chapterId,
            body: { language: SUPPORTED_LANGUAGES.PL, liveTraining: buildLiveTraining() },
          };
        })
        .with(LIVE_LESSON_CREATION_REJECTIONS.MISSING_CREATE_PERMISSION, async () => {
          const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
          const { chapterId } = await helpers.arrangeAuthoredChapter(author);

          return {
            actor: author,
            chapterId,
            body: { language: SUPPORTED_LANGUAGES.EN, liveTraining: buildLiveTraining() },
          };
        })
        .with(LIVE_LESSON_CREATION_REJECTIONS.OTHER_AUTHOR, async () => {
          const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
          const { chapterId } = await helpers.arrangeAuthoredChapter(admin);
          const liveTrainingId = await arrangeScheduledLiveTraining(admin);
          const otherAuthor = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

          return {
            actor: otherAuthor,
            chapterId,
            body: { language: SUPPORTED_LANGUAGES.EN, liveTrainingId },
          };
        })
        .exhaustive();

    it.each(LIVE_LESSON_CREATION_REJECTION_CASES)(
      "rejects with $expectedStatus when $rejection",
      async ({ rejection, expectedStatus, expectedMessage }) => {
        const { actor, chapterId, body } = await arrangeRejectedCreation(rejection);

        const response = await createLiveLesson(actor, {
          title: LIVE_LESSON_TITLE,
          chapterId,
          ...body,
        }).expect(expectedStatus);

        expect(response.body).toMatchObject({ message: expectedMessage });
        expect(await helpers.findChapterLessons(chapterId)).toEqual([]);
      },
    );
  });

  describe("PATCH /api/lesson/:lessonId/live-training", () => {
    const arrangeBaseLanguageLiveLesson = async () => {
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const { chapterId } = await helpers.arrangeAuthoredChapter(admin, {
        availableLocales: [SUPPORTED_LANGUAGES.EN, SUPPORTED_LANGUAGES.PL],
      });
      const created = await createLiveLesson(admin, {
        title: LIVE_LESSON_TITLE,
        chapterId,
        language: SUPPORTED_LANGUAGES.EN,
        liveTraining: buildLiveTraining(),
      }).expect(201);

      return {
        admin,
        chapterId,
        lessonId: created.body.data.id as UUIDType,
        baseLiveTrainingId: created.body.data.liveTrainingId as UUIDType,
      };
    };

    it("adds a live training for a translation of the lesson", async () => {
      const { admin, chapterId, lessonId, baseLiveTrainingId } =
        await arrangeBaseLanguageLiveLesson();

      const response = await attachLiveTraining(admin, lessonId, {
        title: TRANSLATED_LIVE_LESSON_TITLE,
        language: SUPPORTED_LANGUAGES.PL,
        liveTraining: buildLiveTraining(),
      }).expect(200);

      expect(await findLessonLiveTrainings(lessonId)).toEqual([
        { liveTrainingId: baseLiveTrainingId, language: SUPPORTED_LANGUAGES.EN },
        { liveTrainingId: response.body.data.liveTrainingId, language: SUPPORTED_LANGUAGES.PL },
      ]);
      expect(await helpers.findChapterLessons(chapterId)).toEqual([
        expect.objectContaining({
          title: { en: LIVE_LESSON_TITLE, pl: TRANSLATED_LIVE_LESSON_TITLE },
        }),
      ]);
    });

    const arrangeRejectedAttachment = (rejection: LiveLessonAttachmentRejection) =>
      match(rejection)
        .with(LIVE_LESSON_ATTACHMENT_REJECTIONS.NOT_A_LIVE_LESSON, async () => {
          const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
          const { chapterId } = await helpers.arrangeAuthoredChapter(admin);
          const lesson = await helpers.arrangeLesson(chapterId, { type: LESSON_TYPES.CONTENT });

          return { admin, lessonId: lesson.id, language: SUPPORTED_LANGUAGES.EN };
        })
        .with(LIVE_LESSON_ATTACHMENT_REJECTIONS.LANGUAGE_ALREADY_LINKED, async () => {
          const { admin, lessonId } = await arrangeBaseLanguageLiveLesson();

          return { admin, lessonId, language: SUPPORTED_LANGUAGES.EN };
        })
        .with(LIVE_LESSON_ATTACHMENT_REJECTIONS.MISSING_BASE_ASSIGNMENT, async () => {
          const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
          const { chapterId } = await helpers.arrangeAuthoredChapter(admin, {
            availableLocales: [SUPPORTED_LANGUAGES.EN, SUPPORTED_LANGUAGES.PL],
          });
          const lesson = await helpers.arrangeLesson(chapterId, {
            type: LESSON_TYPES.LIVE_TRAINING,
          });

          return { admin, lessonId: lesson.id, language: SUPPORTED_LANGUAGES.PL };
        })
        .with(LIVE_LESSON_ATTACHMENT_REJECTIONS.UNSUPPORTED_LANGUAGE, async () => {
          const { admin, lessonId } = await arrangeBaseLanguageLiveLesson();

          return { admin, lessonId, language: SUPPORTED_LANGUAGES.DE };
        })
        .exhaustive();

    it.each(LIVE_LESSON_ATTACHMENT_REJECTION_CASES)(
      "rejects attaching when $rejection",
      async ({ rejection, expectedMessage }) => {
        const { admin, lessonId, language } = await arrangeRejectedAttachment(rejection);
        const liveTrainingsBefore = await findLessonLiveTrainings(lessonId);

        const response = await attachLiveTraining(admin, lessonId, {
          title: TRANSLATED_LIVE_LESSON_TITLE,
          language,
          liveTraining: buildLiveTraining(),
        }).expect(400);

        expect(response.body).toMatchObject({ message: expectedMessage });
        expect(await findLessonLiveTrainings(lessonId)).toEqual(liveTrainingsBefore);
      },
    );
  });
});
