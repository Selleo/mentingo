import {
  LIVE_TRAINING_DELIVERY_TYPES,
  LIVE_TRAINING_SESSION_STATUSES,
  LIVE_TRAINING_STATUSES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { EnvService } from "src/env/services/env.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  liveTrainingSessionParticipants,
  liveTrainingSessions,
  liveTrainings,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createSecretFactory } from "../../../test/factory/secret.factory";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";
import { createLiveTrainingHelpers } from "../../../test/helpers/live-training";
import {
  FAKE_LIVEKIT_CONFIG,
  UNCONFIGURED_LIVEKIT,
  buildLiveKitIdentity,
  createFakeLiveKitRoomService,
  readParticipantToken,
  storeLiveKitSettings,
} from "../../../test/helpers/livekit";
import { truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  JOIN_REJECTIONS,
  JOIN_REJECTION_CASES,
  JOIN_ROLE_CASES,
  ROOM_MAX_PARTICIPANTS,
  SESSION_HISTORY_ACCESS_CASES,
  SESSION_PARTICIPANTS,
  START_REJECTIONS,
  START_REJECTION_CASES,
} from "./live-training-online-sessions.scenarios";

import type {
  JoinRejection,
  SessionParticipant,
  StartRejection,
} from "./live-training-online-sessions.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { CreateLiveTrainingBody } from "src/live-training/schemas/create-live-training.schema";
import type { SignedInUser } from "test/helpers/course-enrollment";

describe("Live training online sessions (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let defaultTenantId: UUIDType;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let enrollment: ReturnType<typeof createCourseEnrollmentHelpers>;
  let helpers: ReturnType<typeof createLiveTrainingHelpers>;
  let secretFactory: ReturnType<typeof createSecretFactory>;
  const liveKitRooms = createFakeLiveKitRoomService();

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true, manualAutomationEmails: true });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    defaultTenantId = e2e.defaultTenantId;
    runInTenant = (fn) => e2e.runAsTenant(defaultTenantId, fn);
    enrollment = createCourseEnrollmentHelpers({ app, db, runInTenant });
    helpers = createLiveTrainingHelpers({ app, db, runInTenant });
    secretFactory = createSecretFactory(app.get(EnvService));
  });

  beforeEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
    liveKitRooms.reset();
    await helpers.enableLiveTraining();
    await runInTenant(() => storeLiveKitSettings(secretFactory));
  });

  afterEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
  });

  afterAll(async () => {
    liveKitRooms.restore();
    await app.close();
  });

  /** An online training organized by an admin and co-hosted by a trainer, open to every learner. */
  const arrangeOnlineTraining = async (overrides: Partial<CreateLiveTrainingBody> = {}) => {
    const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const hostTrainer = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.TRAINER);
    const learner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const liveTrainingId = await helpers.arrangeLiveTraining(admin, {
      deliveryType: LIVE_TRAINING_DELIVERY_TYPES.ONLINE,
      hostUserIds: [hostTrainer.user.id],
      maxParticipants: ROOM_MAX_PARTICIPANTS,
      ...overrides,
    });

    return { admin, hostTrainer, learner, liveTrainingId };
  };

  type ArrangedTraining = Awaited<ReturnType<typeof arrangeOnlineTraining>>;

  const participantOf = (
    training: ArrangedTraining,
    participant: SessionParticipant,
  ): SignedInUser =>
    match(participant)
      .with(SESSION_PARTICIPANTS.ADMIN, () => training.admin)
      .with(SESSION_PARTICIPANTS.HOST_TRAINER, () => training.hostTrainer)
      .with(SESSION_PARTICIPANTS.LEARNER, () => training.learner)
      .exhaustive();

  const findSession = (sessionId: UUIDType) =>
    runInTenant(async () => {
      const [session] = await db
        .select({
          status: liveTrainingSessions.status,
          livekitRoomName: liveTrainingSessions.livekitRoomName,
        })
        .from(liveTrainingSessions)
        .where(eq(liveTrainingSessions.id, sessionId));

      return session;
    });

  const findRoomName = async (sessionId: UUIDType) => {
    const { livekitRoomName } = await findSession(sessionId);

    if (!livekitRoomName) throw new Error(`Session ${sessionId} has no LiveKit room`);

    return livekitRoomName;
  };

  const findLiveTrainingStatus = (liveTrainingId: UUIDType) =>
    runInTenant(async () => {
      const [liveTraining] = await db
        .select({ status: liveTrainings.status })
        .from(liveTrainings)
        .where(eq(liveTrainings.id, liveTrainingId));

      return liveTraining.status;
    });

  const findSessionIds = (liveTrainingId: UUIDType) =>
    runInTenant(async () => {
      const sessions = await db
        .select({ id: liveTrainingSessions.id })
        .from(liveTrainingSessions)
        .where(eq(liveTrainingSessions.liveTrainingId, liveTrainingId));

      return sessions.map(({ id }) => id);
    });

  const findParticipants = (liveTrainingId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          userId: liveTrainingSessionParticipants.userId,
          role: liveTrainingSessionParticipants.role,
          livekitIdentity: liveTrainingSessionParticipants.livekitIdentity,
          joinCount: liveTrainingSessionParticipants.joinCount,
        })
        .from(liveTrainingSessionParticipants)
        .where(eq(liveTrainingSessionParticipants.liveTrainingId, liveTrainingId)),
    );

  const roomsOf = (liveTrainingId: UUIDType) =>
    [...liveKitRooms.rooms.keys()].filter((roomName) => roomName.includes(liveTrainingId));

  describe("starting a session", () => {
    it("opens a LiveKit room sized to the training and waits for participants", async () => {
      const training = await arrangeOnlineTraining();

      const response = await helpers
        .startSession(training.admin, training.liveTrainingId)
        .expect(201);

      const sessionId = response.body.data.id;
      expect(response.body.data).toMatchObject({
        status: LIVE_TRAINING_SESSION_STATUSES.WAITING,
        startedByUserId: training.admin.user.id,
        endedAt: null,
        activeParticipantCount: 0,
      });
      expect(liveKitRooms.rooms.get(await findRoomName(sessionId))).toMatchObject({
        maxParticipants: ROOM_MAX_PARTICIPANTS,
        metadata: JSON.stringify({
          tenantId: defaultTenantId,
          liveTrainingId: training.liveTrainingId,
          sessionId,
        }),
      });
      expect(await findLiveTrainingStatus(training.liveTrainingId)).toBe(
        LIVE_TRAINING_STATUSES.ACTIVE,
      );
    });

    it.each(START_REJECTION_CASES)(
      "refuses to start when $title",
      async ({ rejection, status, message }) => {
        const training = await arrangeOnlineTraining();
        const starter = await arrangeStartRejection(rejection, training);
        const sessionIdsBefore = await findSessionIds(training.liveTrainingId);
        const roomsBefore = roomsOf(training.liveTrainingId);

        const response = await helpers.startSession(starter, training.liveTrainingId);

        expect({ status: response.status, message: response.body.message }).toEqual({
          status,
          message,
        });
        expect(await findSessionIds(training.liveTrainingId)).toEqual(sessionIdsBefore);
        expect(roomsOf(training.liveTrainingId)).toEqual(roomsBefore);
      },
    );

    it("starts a fresh session once the previous one has ended", async () => {
      const training = await arrangeOnlineTraining();
      const firstSessionId = await helpers.arrangeStartedSession(
        training.admin,
        training.liveTrainingId,
      );
      await helpers.endSession(training.admin, training.liveTrainingId, firstSessionId).expect(201);

      const secondSessionId = await helpers.arrangeStartedSession(
        training.admin,
        training.liveTrainingId,
      );

      const response = await helpers
        .getSessions(training.admin, training.liveTrainingId)
        .expect(200);
      expect(response.body.data).toEqual([
        expect.objectContaining({
          id: secondSessionId,
          status: LIVE_TRAINING_SESSION_STATUSES.WAITING,
        }),
        expect.objectContaining({
          id: firstSessionId,
          status: LIVE_TRAINING_SESSION_STATUSES.ENDED,
        }),
      ]);
    });
  });

  const arrangeStartRejection = (rejection: StartRejection, training: ArrangedTraining) =>
    match(rejection)
      .with(START_REJECTIONS.LIVEKIT_UNCONFIGURED, async () => {
        await runInTenant(() => storeLiveKitSettings(secretFactory, UNCONFIGURED_LIVEKIT));

        return training.admin;
      })
      .with(START_REJECTIONS.PARALLEL_SESSION_LIMIT, async () => {
        await helpers.enableLiveTraining({ liveTrainingMaxParallelSessions: 1 });
        const otherTrainingId = await helpers.arrangeLiveTraining(training.admin);
        await helpers.arrangeStartedSession(training.admin, otherTrainingId);

        return training.admin;
      })
      .with(START_REJECTIONS.ALREADY_RUNNING, async () => {
        await helpers.arrangeStartedSession(training.admin, training.liveTrainingId);

        return training.admin;
      })
      .with(START_REJECTIONS.LEARNER_STARTS, async () => training.learner)
      .exhaustive();

  describe("joining the running session", () => {
    it.each(JOIN_ROLE_CASES)(
      "$title",
      async ({ participant, viewerPermissions, expectedRole, expectedSources }) => {
        const training = await arrangeOnlineTraining({ settings: { viewerPermissions } });
        const sessionId = await helpers.arrangeStartedSession(
          training.admin,
          training.liveTrainingId,
        );
        const joiningUser = participantOf(training, participant);
        const identity = buildLiveKitIdentity(sessionId, joiningUser.user.id);

        const response = await helpers
          .joinCurrentSession(joiningUser, training.liveTrainingId)
          .expect(201);

        expect(response.body.data).toEqual({
          sessionId,
          livekitUrl: FAKE_LIVEKIT_CONFIG.url,
          token: expect.any(String),
          identity,
          role: expectedRole,
          viewerPermissions,
        });
        expect(await readParticipantToken(response.body.data.token)).toMatchObject({
          sub: identity,
          video: {
            room: await findRoomName(sessionId),
            roomJoin: true,
            canPublishSources: expectedSources,
          },
        });
        expect(await findParticipants(training.liveTrainingId)).toEqual([
          {
            userId: joiningUser.user.id,
            role: expectedRole,
            livekitIdentity: identity,
            joinCount: 0,
          },
        ]);
      },
    );

    it.each(JOIN_REJECTION_CASES)(
      "refuses to let a learner join when $title",
      async ({ rejection, status, message }) => {
        const training = await arrangeJoinRejection(rejection);

        const response = await helpers.joinCurrentSession(
          training.learner,
          training.liveTrainingId,
        );

        expect({ status: response.status, message: response.body.message }).toEqual({
          status,
          message,
        });
        expect(await findParticipants(training.liveTrainingId)).toEqual([]);
      },
    );

    it("lists the profile pictures of everyone who joined the running session", async () => {
      const training = await arrangeOnlineTraining();
      await helpers.arrangeStartedSession(training.admin, training.liveTrainingId);
      await helpers.joinCurrentSession(training.hostTrainer, training.liveTrainingId).expect(201);
      await helpers.joinCurrentSession(training.learner, training.liveTrainingId).expect(201);

      const response = await helpers
        .sendAs(
          training.learner,
          request(app.getHttpServer()).get(
            `/api/live-training/${training.liveTrainingId}/sessions/participants/profile-pictures`,
          ),
        )
        .query({ language: SUPPORTED_LANGUAGES.EN })
        .expect(200);

      expect(response.body.data).toHaveLength(2);
      expect(response.body.data).toEqual(
        expect.arrayContaining([
          { userId: training.hostTrainer.user.id, profilePictureUrl: null },
          { userId: training.learner.user.id, profilePictureUrl: null },
        ]),
      );
    });
  });

  const arrangeJoinRejection = (rejection: JoinRejection) =>
    match(rejection)
      .with(JOIN_REJECTIONS.ROOM_FULL, async () => {
        const training = await arrangeOnlineTraining();
        const sessionId = await helpers.arrangeStartedSession(
          training.admin,
          training.liveTrainingId,
        );
        liveKitRooms.setParticipantCount(await findRoomName(sessionId), ROOM_MAX_PARTICIPANTS);

        return training;
      })
      .with(JOIN_REJECTIONS.OFFLINE_TRAINING, async () => {
        const training = await arrangeOnlineTraining({
          deliveryType: LIVE_TRAINING_DELIVERY_TYPES.OFFLINE,
        });
        await helpers.arrangeStartedSession(training.admin, training.liveTrainingId);

        return training;
      })
      .with(JOIN_REJECTIONS.NO_RUNNING_SESSION, () => arrangeOnlineTraining())
      .exhaustive();

  describe("ending a session", () => {
    it("closes the LiveKit room and ends the session and the training", async () => {
      const training = await arrangeOnlineTraining();
      const sessionId = await helpers.arrangeStartedSession(
        training.admin,
        training.liveTrainingId,
      );
      const roomName = await findRoomName(sessionId);

      const response = await helpers
        .endSession(training.hostTrainer, training.liveTrainingId, sessionId)
        .expect(201);

      expect(response.body.data).toMatchObject({
        id: sessionId,
        status: LIVE_TRAINING_SESSION_STATUSES.ENDED,
        endedByUserId: training.hostTrainer.user.id,
        endReason: LIVE_TRAINING_SESSION_STATUSES.ENDED,
        activeParticipantCount: 0,
      });
      expect(liveKitRooms.rooms.has(roomName)).toBe(false);
      expect(await findLiveTrainingStatus(training.liveTrainingId)).toBe(
        LIVE_TRAINING_STATUSES.ENDED,
      );
    });

    it("returns the already ended session unchanged without closing the room again", async () => {
      const training = await arrangeOnlineTraining();
      const sessionId = await helpers.arrangeStartedSession(
        training.admin,
        training.liveTrainingId,
      );
      const roomName = await findRoomName(sessionId);
      const firstEnd = await helpers
        .endSession(training.admin, training.liveTrainingId, sessionId)
        .expect(201);

      const secondEnd = await helpers
        .endSession(training.hostTrainer, training.liveTrainingId, sessionId)
        .expect(201);

      expect(secondEnd.body.data).toEqual(firstEnd.body.data);
      expect(liveKitRooms.deleteRoom.mock.calls.filter(([name]) => name === roomName)).toHaveLength(
        1,
      );
    });

    it("ends the session even when LiveKit has already closed its room", async () => {
      const training = await arrangeOnlineTraining();
      const sessionId = await helpers.arrangeStartedSession(
        training.admin,
        training.liveTrainingId,
      );
      liveKitRooms.closeRoomOnProvider(await findRoomName(sessionId));

      await helpers.endSession(training.admin, training.liveTrainingId, sessionId).expect(201);

      expect(await findSession(sessionId)).toMatchObject({
        status: LIVE_TRAINING_SESSION_STATUSES.ENDED,
      });
    });
  });

  describe("session history", () => {
    it.each(SESSION_HISTORY_ACCESS_CASES)(
      "answers $status when the $participant asks for it",
      async ({ participant, status }) => {
        const training = await arrangeOnlineTraining();
        await helpers.arrangeStartedSession(training.admin, training.liveTrainingId);

        await helpers
          .getSessions(participantOf(training, participant), training.liveTrainingId)
          .expect(status);
      },
    );
  });
});
