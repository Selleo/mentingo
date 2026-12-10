import {
  LIVE_TRAINING_DELIVERY_TYPES,
  LIVE_TRAINING_SESSION_STATUSES,
  LIVE_TRAINING_STATUSES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { EnvService } from "src/env/services/env.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  liveTrainingAttendance,
  liveTrainingSessionParticipants,
  liveTrainingSessions,
  liveTrainings,
  studentLessonProgress,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createLiveTrainingSessionFactory } from "../../../test/factory/live-training-session.factory";
import { createLiveTrainingFactory } from "../../../test/factory/live-training.factory";
import { createSecretFactory } from "../../../test/factory/secret.factory";
import { createTenantFactory } from "../../../test/factory/tenant.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";
import { createLiveTrainingHelpers } from "../../../test/helpers/live-training";
import {
  FAKE_LIVEKIT_CONFIG,
  buildLiveKitIdentity,
  buildLiveKitWebhookBody,
  createFakeLiveKitRoomService,
  signLiveKitWebhook,
  storeLiveKitSettings,
} from "../../../test/helpers/livekit";
import { truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  FOREIGN_PARTICIPANT_IDENTITY,
  IGNORED_EVENT_CASES,
  IGNORED_EVENT_KINDS,
  LEAVE_EVENT_CASES,
  LIVEKIT_WEBHOOK_EVENTS,
  OTHER_LIVEKIT_SECRET,
  RECONNECTING_LEARNER_TIMELINE,
  SECONDS_IN_ROOM_BEFORE_IT_FINISHED,
  UNEXPECTED_ROOM_FINISHED_REASON,
  UNVERIFIED_WEBHOOK_CASES,
  WEBHOOK_SIGNATURES,
} from "./livekit-webhooks.scenarios";

import type { IgnoredEventKind, WebhookSignature } from "./livekit-webhooks.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";
import type { LiveKitWebhookEventInput } from "test/helpers/livekit";

const WEBHOOK_PATH = "/api/live-training/livekit/webhook";

describe("LiveKit webhooks (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runAsTenant: <T>(tenantId: UUIDType, fn: () => Promise<T>) => Promise<T>;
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
    runAsTenant = e2e.runAsTenant;
    runInTenant = (fn) => runAsTenant(e2e.defaultTenantId, fn);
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

  const sessionClockStart = () => new Date(Math.floor(Date.now() / 1000) * 1000 - 10 * 60 * 1000);

  const secondsAfter = (start: Date, seconds: number) => new Date(start.getTime() + seconds * 1000);

  const sendWebhook = async (
    event: LiveKitWebhookEventInput,
    signature: WebhookSignature = WEBHOOK_SIGNATURES.VALID,
  ) => {
    const rawBody = buildLiveKitWebhookBody(event);
    const authorization = await match(signature)
      .with(WEBHOOK_SIGNATURES.VALID, () => signLiveKitWebhook(rawBody))
      .with(WEBHOOK_SIGNATURES.UNSIGNED, async () => null)
      .with(WEBHOOK_SIGNATURES.WRONG_SECRET, () =>
        signLiveKitWebhook(rawBody, {
          apiKey: FAKE_LIVEKIT_CONFIG.apiKey,
          apiSecret: OTHER_LIVEKIT_SECRET,
        }),
      )
      .with(WEBHOOK_SIGNATURES.BODY_CHANGED_AFTER_SIGNING, () =>
        signLiveKitWebhook(buildLiveKitWebhookBody({ ...event, roomName: "lt_changed_room" })),
      )
      .exhaustive();
    const pendingRequest = request(app.getHttpServer())
      .post(WEBHOOK_PATH)
      .set("Content-Type", "application/webhook+json");

    if (authorization) pendingRequest.set("Authorization", authorization);

    return pendingRequest.send(rawBody);
  };

  const deliverWebhook = async (event: LiveKitWebhookEventInput) => {
    const response = await sendWebhook(event);
    expect(response.status).toBe(201);

    return response;
  };

  /** Starts an online training run by an admin and co-hosted by a trainer, with its room open. */
  const arrangeRunningSession = async () => {
    const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const hostTrainer = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.TRAINER);
    const learner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const liveTrainingId = await helpers.arrangeLiveTraining(admin, {
      deliveryType: LIVE_TRAINING_DELIVERY_TYPES.ONLINE,
      hostUserIds: [hostTrainer.user.id],
    });

    return { admin, hostTrainer, learner, ...(await arrangeOpenRoom(admin, liveTrainingId)) };
  };

  const arrangeOpenRoom = async (host: SignedInUser, liveTrainingId: UUIDType) => {
    const sessionId = await helpers.arrangeStartedSession(host, liveTrainingId);
    const [session] = await runInTenant(() =>
      db
        .select({ roomName: liveTrainingSessions.livekitRoomName })
        .from(liveTrainingSessions)
        .where(eq(liveTrainingSessions.id, sessionId)),
    );

    if (!session.roomName) throw new Error(`Session ${sessionId} has no LiveKit room`);

    return { liveTrainingId, sessionId, roomName: session.roomName };
  };

  type RunningSession = Awaited<ReturnType<typeof arrangeOpenRoom>>;

  const participantEvent = (
    session: RunningSession,
    participant: SignedInUser,
    event: string,
    occurredAt: Date,
  ): LiveKitWebhookEventInput => ({
    event,
    roomName: session.roomName,
    identity: buildLiveKitIdentity(session.sessionId, participant.user.id),
    occurredAt,
  });

  /** Lets the participant join through Mentingo, then delivers LiveKit's join event for them. */
  const enterRoom = async (
    session: RunningSession,
    participant: SignedInUser,
    occurredAt: Date,
  ) => {
    await helpers.joinCurrentSession(participant, session.liveTrainingId);
    await deliverWebhook(
      participantEvent(session, participant, LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_JOINED, occurredAt),
    );
  };

  const leaveRoom = (
    session: RunningSession,
    participant: SignedInUser,
    occurredAt: Date,
    event: string = LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_LEFT,
  ) => deliverWebhook(participantEvent(session, participant, event, occurredAt));

  const getSessionDetails = async (viewer: SignedInUser, session: RunningSession) => {
    const response = await helpers
      .getSession(viewer, session.liveTrainingId, session.sessionId)
      .expect(200);

    return response.body.data;
  };

  const participantDetails = async (
    viewer: SignedInUser,
    session: RunningSession,
    participant: SignedInUser,
  ) => {
    const details = await getSessionDetails(viewer, session);

    return details.participants.find(
      ({ user }: { user: { id: UUIDType } }) => user.id === participant.user.id,
    );
  };

  const toIsoString = (timestamp: string | null) => timestamp && new Date(timestamp).toISOString();

  const findLiveTrainingStatus = (liveTrainingId: UUIDType) =>
    runInTenant(async () => {
      const [liveTraining] = await db
        .select({ status: liveTrainings.status })
        .from(liveTrainings)
        .where(eq(liveTrainings.id, liveTrainingId));

      return liveTraining.status;
    });

  const findRecordedAttendanceOf = (userId: UUIDType) =>
    Promise.all([
      dbAdmin
        .select({ id: liveTrainingSessionParticipants.id })
        .from(liveTrainingSessionParticipants)
        .where(eq(liveTrainingSessionParticipants.userId, userId)),
      dbAdmin
        .select({ id: liveTrainingAttendance.id })
        .from(liveTrainingAttendance)
        .where(eq(liveTrainingAttendance.userId, userId)),
    ]).then(([participants, intervals]) => ({ participants, intervals }));

  describe("verification", () => {
    it.each(UNVERIFIED_WEBHOOK_CASES)(
      "rejects $title without recording attendance",
      async ({ signature }) => {
        const running = await arrangeRunningSession();

        const response = await sendWebhook(
          participantEvent(
            running,
            running.learner,
            LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_JOINED,
            new Date(),
          ),
          signature,
        );

        expect({ status: response.status, message: response.body.message }).toEqual({
          status: 401,
          message: "liveTraining.errors.liveKitWebhookUnauthorized",
        });
        expect(await findRecordedAttendanceOf(running.learner.user.id)).toEqual({
          participants: [],
          intervals: [],
        });
      },
    );

    it.each(IGNORED_EVENT_CASES)(
      "acknowledges $title without recording attendance",
      async ({ kind }) => {
        const running = await arrangeRunningSession();
        const { event, participantId } = await arrangeIgnoredEvent(kind, running);

        const response = await deliverWebhook(event);

        expect(response.body).toEqual({ data: { received: true } });
        expect(await findRecordedAttendanceOf(participantId)).toEqual({
          participants: [],
          intervals: [],
        });
        expect(await getSessionDetails(running.admin, running)).toMatchObject({
          status: LIVE_TRAINING_SESSION_STATUSES.WAITING,
          participants: [],
        });
      },
    );
  });

  const arrangeIgnoredEvent = (
    kind: IgnoredEventKind,
    running: RunningSession & {
      learner: SignedInUser;
    },
  ) =>
    match(kind)
      .with(IGNORED_EVENT_KINDS.UNKNOWN_ROOM, async () => ({
        event: participantEvent(
          { ...running, roomName: `lt_${running.liveTrainingId}_unknown` },
          running.learner,
          LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_JOINED,
          new Date(),
        ),
        participantId: running.learner.user.id,
      }))
      .with(IGNORED_EVENT_KINDS.FOREIGN_IDENTITY, async () => ({
        event: {
          event: LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_JOINED,
          roomName: running.roomName,
          identity: FOREIGN_PARTICIPANT_IDENTITY,
        },
        participantId: running.learner.user.id,
      }))
      .with(IGNORED_EVENT_KINDS.OTHER_TENANT_ROOM, async () => {
        const otherTenant = await createTenantFactory(dbAdmin).create();
        const foreignSession = await runAsTenant(otherTenant.id, async () => {
          const organizer = await createUserFactory(db).create({ tenantId: otherTenant.id });
          const liveTraining = await createLiveTrainingFactory(db).create({
            authorId: organizer.id,
            deliveryType: LIVE_TRAINING_DELIVERY_TYPES.ONLINE,
            status: LIVE_TRAINING_STATUSES.ACTIVE,
          });
          const session = await createLiveTrainingSessionFactory(db).create({
            liveTrainingId: liveTraining.id,
          });

          return { organizer, session };
        });

        return {
          event: {
            event: LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_JOINED,
            roomName: foreignSession.session.livekitRoomName ?? "",
            identity: buildLiveKitIdentity(foreignSession.session.id, foreignSession.organizer.id),
          },
          participantId: foreignSession.organizer.id,
        };
      })
      .exhaustive();

  describe("attendance", () => {
    it("opens attendance and activates the waiting session when a participant joins", async () => {
      const running = await arrangeRunningSession();
      const joinedAt = sessionClockStart();

      await enterRoom(running, running.learner, joinedAt);

      expect(await getSessionDetails(running.admin, running)).toMatchObject({
        status: LIVE_TRAINING_SESSION_STATUSES.ACTIVE,
        activeParticipantCount: 1,
        uniqueParticipantCount: 1,
        peakParticipantCount: 1,
      });
      const learner = await participantDetails(running.admin, running, running.learner);
      expect({
        joinCount: learner.joinCount,
        firstJoinedAt: toIsoString(learner.firstJoinedAt),
        intervals: learner.intervals.length,
        openSince: toIsoString(learner.intervals[0].joinedAt),
        leftAt: learner.intervals[0].leftAt,
      }).toEqual({
        joinCount: 1,
        firstJoinedAt: joinedAt.toISOString(),
        intervals: 1,
        openSince: joinedAt.toISOString(),
        leftAt: null,
      });
    });

    it("keeps a single open attendance interval when LiveKit repeats a join event", async () => {
      const running = await arrangeRunningSession();
      const joinedAt = sessionClockStart();
      await enterRoom(running, running.learner, joinedAt);

      await deliverWebhook(
        participantEvent(
          running,
          running.learner,
          LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_JOINED,
          secondsAfter(joinedAt, 5),
        ),
      );

      const learner = await participantDetails(running.admin, running, running.learner);
      expect({ intervals: learner.intervals.length, joinCount: learner.joinCount }).toEqual({
        intervals: 1,
        joinCount: 1,
      });
      expect(await getSessionDetails(running.admin, running)).toMatchObject({
        activeParticipantCount: 1,
        peakParticipantCount: 1,
      });
    });

    it.each(LEAVE_EVENT_CASES)(
      "closes a learner's attendance on $event and keeps the session running",
      async ({ event }) => {
        const running = await arrangeRunningSession();
        const joinedAt = sessionClockStart();
        await enterRoom(running, running.learner, joinedAt);

        await leaveRoom(running, running.learner, secondsAfter(joinedAt, 60), event);

        const learner = await participantDetails(running.admin, running, running.learner);
        expect({
          totalSeconds: learner.totalSeconds,
          lastLeftAt: toIsoString(learner.lastLeftAt),
          disconnectReason: learner.intervals[0].disconnectReason,
        }).toEqual({
          totalSeconds: 60,
          lastLeftAt: secondsAfter(joinedAt, 60).toISOString(),
          disconnectReason: event,
        });
        expect(await getSessionDetails(running.admin, running)).toMatchObject({
          status: LIVE_TRAINING_SESSION_STATUSES.ACTIVE,
          activeParticipantCount: 0,
          uniqueParticipantCount: 1,
          peakParticipantCount: 1,
        });
      },
    );

    it("adds up a learner's attended time across reconnects", async () => {
      const running = await arrangeRunningSession();
      const clockStart = sessionClockStart();
      const at = (seconds: number) => secondsAfter(clockStart, seconds);

      await enterRoom(running, running.learner, at(RECONNECTING_LEARNER_TIMELINE.firstJoin));
      await leaveRoom(running, running.learner, at(RECONNECTING_LEARNER_TIMELINE.firstLeave));
      await deliverWebhook(
        participantEvent(
          running,
          running.learner,
          LIVEKIT_WEBHOOK_EVENTS.PARTICIPANT_JOINED,
          at(RECONNECTING_LEARNER_TIMELINE.rejoin),
        ),
      );
      await leaveRoom(running, running.learner, at(RECONNECTING_LEARNER_TIMELINE.secondLeave));

      const learner = await participantDetails(running.admin, running, running.learner);
      expect({
        joinCount: learner.joinCount,
        totalSeconds: learner.totalSeconds,
        firstJoinedAt: toIsoString(learner.firstJoinedAt),
        lastLeftAt: toIsoString(learner.lastLeftAt),
        intervals: learner.intervals.length,
      }).toEqual({
        joinCount: 2,
        totalSeconds: RECONNECTING_LEARNER_TIMELINE.attendedSeconds,
        firstJoinedAt: at(RECONNECTING_LEARNER_TIMELINE.firstJoin).toISOString(),
        lastLeftAt: at(RECONNECTING_LEARNER_TIMELINE.secondLeave).toISOString(),
        intervals: 2,
      });
    });
  });

  describe("hosts leaving", () => {
    it("keeps the session running while another host is still in the room", async () => {
      const running = await arrangeRunningSession();
      const joinedAt = sessionClockStart();
      await enterRoom(running, running.admin, joinedAt);
      await enterRoom(running, running.hostTrainer, joinedAt);

      await leaveRoom(running, running.admin, secondsAfter(joinedAt, 30));

      expect(await getSessionDetails(running.admin, running)).toMatchObject({
        status: LIVE_TRAINING_SESSION_STATUSES.ACTIVE,
        activeParticipantCount: 1,
      });
      expect(liveKitRooms.rooms.has(running.roomName)).toBe(true);
    });

    it("ends the session and closes its room when the last host leaves", async () => {
      const running = await arrangeRunningSession();
      const joinedAt = sessionClockStart();
      await enterRoom(running, running.hostTrainer, joinedAt);
      await enterRoom(running, running.learner, joinedAt);

      await leaveRoom(running, running.hostTrainer, secondsAfter(joinedAt, 30));

      expect(await getSessionDetails(running.admin, running)).toMatchObject({
        status: LIVE_TRAINING_SESSION_STATUSES.ENDED,
        endedByUserId: running.hostTrainer.user.id,
        endReason: LIVE_TRAINING_SESSION_STATUSES.ENDED,
        activeParticipantCount: 0,
      });
      expect(liveKitRooms.rooms.has(running.roomName)).toBe(false);
      expect(await findLiveTrainingStatus(running.liveTrainingId)).toBe(
        LIVE_TRAINING_STATUSES.ENDED,
      );
    });

    it("completes the linked live lesson only for enrolled learners who attended", async () => {
      const admin = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const attendingLearner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const absentLearner = await enrollment.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const { courseId, lessonId, liveTrainingId } = await helpers.arrangeLiveLesson(admin, {
        deliveryType: LIVE_TRAINING_DELIVERY_TYPES.ONLINE,
      });
      await helpers.arrangeEnrollment(attendingLearner.user.id, courseId);
      await helpers.arrangeEnrollment(absentLearner.user.id, courseId);
      const running = await arrangeOpenRoom(admin, liveTrainingId);
      const joinedAt = sessionClockStart();
      await enterRoom(running, admin, joinedAt);
      await enterRoom(running, attendingLearner, joinedAt);
      await leaveRoom(running, attendingLearner, secondsAfter(joinedAt, 600));

      await leaveRoom(running, admin, secondsAfter(joinedAt, 610));

      const completions = await runInTenant(() =>
        db
          .select({
            studentId: studentLessonProgress.studentId,
            completedAt: studentLessonProgress.completedAt,
          })
          .from(studentLessonProgress)
          .where(eq(studentLessonProgress.lessonId, lessonId)),
      );
      expect(completions).toEqual([
        { studentId: attendingLearner.user.id, completedAt: expect.any(String) },
      ]);
    });
  });

  describe("room finished by LiveKit", () => {
    it("marks the session failed and closes open attendance when the room finishes unexpectedly", async () => {
      const running = await arrangeRunningSession();
      const joinedAt = sessionClockStart();
      await enterRoom(running, running.learner, joinedAt);

      await deliverWebhook({
        event: LIVEKIT_WEBHOOK_EVENTS.ROOM_FINISHED,
        roomName: running.roomName,
        occurredAt: secondsAfter(joinedAt, SECONDS_IN_ROOM_BEFORE_IT_FINISHED),
      });

      expect(await getSessionDetails(running.admin, running)).toMatchObject({
        status: LIVE_TRAINING_SESSION_STATUSES.FAILED,
        endReason: UNEXPECTED_ROOM_FINISHED_REASON,
        activeParticipantCount: 0,
      });
      const learner = await participantDetails(running.admin, running, running.learner);
      expect({
        totalSeconds: learner.totalSeconds,
        disconnectReason: learner.intervals[0].disconnectReason,
      }).toEqual({
        totalSeconds: SECONDS_IN_ROOM_BEFORE_IT_FINISHED,
        disconnectReason: UNEXPECTED_ROOM_FINISHED_REASON,
      });
    });

    it("ends the training so a new session can start after the room finishes unexpectedly", async () => {
      const running = await arrangeRunningSession();

      await deliverWebhook({
        event: LIVEKIT_WEBHOOK_EVENTS.ROOM_FINISHED,
        roomName: running.roomName,
      });

      expect(await findLiveTrainingStatus(running.liveTrainingId)).toBe(
        LIVE_TRAINING_STATUSES.ENDED,
      );
      await helpers.startSession(running.admin, running.liveTrainingId).expect(201);
    });

    it("leaves a session the host already ended as ended", async () => {
      const running = await arrangeRunningSession();
      await helpers
        .endSession(running.admin, running.liveTrainingId, running.sessionId)
        .expect(201);

      await deliverWebhook({
        event: LIVEKIT_WEBHOOK_EVENTS.ROOM_FINISHED,
        roomName: running.roomName,
      });

      const [session] = await runInTenant(() =>
        db
          .select({
            status: liveTrainingSessions.status,
            endReason: liveTrainingSessions.endReason,
          })
          .from(liveTrainingSessions)
          .where(
            and(
              eq(liveTrainingSessions.id, running.sessionId),
              eq(liveTrainingSessions.liveTrainingId, running.liveTrainingId),
            ),
          ),
      );
      expect(session).toEqual({
        status: LIVE_TRAINING_SESSION_STATUSES.ENDED,
        endReason: LIVE_TRAINING_SESSION_STATUSES.ENDED,
      });
    });
  });
});
