import {
  LESSON_TYPES,
  LIVE_TRAINING_DELIVERY_TYPES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { EnvService } from "src/env/services/env.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { lessons, liveTrainingSessions } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createSecretFactory } from "../../../test/factory/secret.factory";
import { createCourseVersionHelpers } from "../../../test/helpers/course-versions";
import { requirePresent } from "../../../test/helpers/lesson";
import {
  LIVE_TRAINING_TEST_TIMEZONE,
  createLiveTrainingHelpers,
  getFutureScheduleStep,
} from "../../../test/helpers/live-training";
import {
  buildLiveKitIdentity,
  buildLiveKitWebhookBody,
  createFakeLiveKitRoomService,
  signLiveKitWebhook,
  storeLiveKitSettings,
} from "../../../test/helpers/livekit";
import { truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  DELIVERY_TYPE_CASES,
  LIVEKIT_PARTICIPANT_JOINED,
} from "./course-version-live-training.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { LiveTrainingDeliveryType } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

describe("Live training across course versions (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ReturnType<typeof createCourseVersionHelpers>;
  let liveTrainingHelpers: ReturnType<typeof createLiveTrainingHelpers>;
  let secretFactory: ReturnType<typeof createSecretFactory>;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  const liveKitRooms = createFakeLiveKitRoomService();

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true, manualAutomationEmails: true });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    helpers = createCourseVersionHelpers({
      app,
      db,
      dbAdmin,
      tenantId: e2e.defaultTenantId,
      runInTenant,
    });
    liveTrainingHelpers = createLiveTrainingHelpers({ app, db, runInTenant });
    secretFactory = createSecretFactory(app.get(EnvService));
  });

  beforeEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
    liveKitRooms.reset();
    await liveTrainingHelpers.enableLiveTraining();
    await runInTenant(() => storeLiveKitSettings(secretFactory));
  });

  afterEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
  });

  afterAll(async () => {
    liveKitRooms.restore();
    await app.close();
  });

  const addLiveLesson = async (
    trainer: SignedInUser,
    chapterId: UUIDType,
    deliveryType: LiveTrainingDeliveryType,
  ) => {
    const response = await request(app.getHttpServer())
      .post("/api/lesson/beta-create-lesson/live")
      .set("Cookie", trainer.cookies)
      .send({
        title: "Live lesson",
        chapterId,
        language: SUPPORTED_LANGUAGES.EN,
        liveTraining: {
          title: "Live lesson training",
          startsAt: getFutureScheduleStep(60),
          endsAt: getFutureScheduleStep(120),
          timezone: LIVE_TRAINING_TEST_TIMEZONE,
          deliveryType,
        },
      })
      .expect(201);
    const lessonId: UUIDType = response.body.data.id;
    const liveTrainingId: UUIDType = response.body.data.liveTrainingId;
    const [liveLesson] = await runInTenant(() =>
      db.select({ lineageId: lessons.lineageId }).from(lessons).where(eq(lessons.id, lessonId)),
    );

    return { lessonId, liveTrainingId, lineageId: liveLesson.lineageId };
  };

  /** One learner is still on the first version of the course, the other started on the second. */
  const arrangeLearnersOnTwoVersions = async (deliveryType: LiveTrainingDeliveryType) => {
    const {
      author,
      course,
      chapters,
      lessons: courseLessons,
    } = await helpers.arrangeAuthoredCourse([[LESSON_TYPES.CONTENT]]);
    const trainer = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const liveLesson = await addLiveLesson(trainer, chapters[0].chapter.id, deliveryType);
    const olderVersionLearner = await helpers.arrangeLearnerWithCompletedLessons(course.id, [
      courseLessons[0].id,
    ]);
    const { draftVersionId } = await helpers.arrangeStructuralVersionPublished(author, course.id);
    const newerVersionLearner = await helpers.arrangeLearnerWithCompletedLessons(course.id, []);
    const newerLiveLesson = await helpers.findLessonOfVersion(draftVersionId, liveLesson.lineageId);

    return {
      trainer,
      liveTrainingId: liveLesson.liveTrainingId,
      olderVersionLearner,
      newerVersionLearner,
      olderLessonId: liveLesson.lessonId,
      newerLessonId: newerLiveLesson.id,
    };
  };

  const joinOnlineSession = async (
    learner: SignedInUser,
    liveTrainingId: UUIDType,
    sessionId: UUIDType,
  ) => {
    const [session] = await runInTenant(() =>
      db
        .select({ roomName: liveTrainingSessions.livekitRoomName })
        .from(liveTrainingSessions)
        .where(eq(liveTrainingSessions.id, sessionId)),
    );
    await liveTrainingHelpers.joinCurrentSession(learner, liveTrainingId).expect(201);
    const webhookBody = buildLiveKitWebhookBody({
      event: LIVEKIT_PARTICIPANT_JOINED,
      roomName: requirePresent(session.roomName, "LiveKit room"),
      identity: buildLiveKitIdentity(sessionId, learner.user.id),
    });

    await request(app.getHttpServer())
      .post("/api/live-training/livekit/webhook")
      .set("Content-Type", "application/webhook+json")
      .set("Authorization", await signLiveKitWebhook(webhookBody))
      .send(webhookBody)
      .expect(201);
  };

  const findCompletedLessonIds = async (learner: SignedInUser, lessonIds: UUIDType[]) => {
    const progress = await Promise.all(
      lessonIds.map((lessonId) => helpers.findSingleLessonProgress(learner.user.id, lessonId)),
    );

    return lessonIds.filter((_, index) => progress[index]?.completedAt);
  };

  it.each(DELIVERY_TYPE_CASES)(
    "ending an $deliveryType session completes the live lesson of each learner's own version",
    async ({ deliveryType }) => {
      const {
        trainer,
        liveTrainingId,
        olderVersionLearner,
        newerVersionLearner,
        olderLessonId,
        newerLessonId,
      } = await arrangeLearnersOnTwoVersions(deliveryType);
      const sessionId = await liveTrainingHelpers.arrangeStartedSession(trainer, liveTrainingId);
      await match(deliveryType)
        .with(LIVE_TRAINING_DELIVERY_TYPES.ONLINE, async () => {
          await joinOnlineSession(olderVersionLearner, liveTrainingId, sessionId);
          await joinOnlineSession(newerVersionLearner, liveTrainingId, sessionId);
        })
        .with(LIVE_TRAINING_DELIVERY_TYPES.OFFLINE, async () => undefined)
        .exhaustive();

      await liveTrainingHelpers.endSession(trainer, liveTrainingId, sessionId).expect(201);

      const liveLessonIds = [olderLessonId, newerLessonId];
      expect(await findCompletedLessonIds(olderVersionLearner, liveLessonIds)).toEqual([
        olderLessonId,
      ]);
      expect(await findCompletedLessonIds(newerVersionLearner, liveLessonIds)).toEqual([
        newerLessonId,
      ]);
    },
  );
});
