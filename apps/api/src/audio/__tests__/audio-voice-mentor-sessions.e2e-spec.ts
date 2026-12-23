import { createPublicKey, verify, randomUUID } from "node:crypto";

import { LUMA_SOCKET_EMIT_EVENTS, LUMA_SOCKET_LISTEN_EVENTS } from "@mentingo/luma-sdk";
import { SUPPORTED_LANGUAGES, VOICE_ACTION, VOICE_SOCKET_EVENT } from "@repo/shared";
import { match } from "ts-pattern";

import { THREAD_STATUS } from "src/ai/utils/ai.type";
import { InstallationSigningService } from "src/integration/installation-signing.service";
import { DB } from "src/storage/db/db.providers";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createStudentCourseFactory } from "../../../test/factory/student-course.factory";
import { createTenantFactory } from "../../../test/factory/tenant.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { startFakeLumaVoice, type FakeLumaVoice } from "../../../test/helpers/fake-luma-voice";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import {
  arrangeStartedVoiceMentor,
  arrangeVoiceMentorLesson,
  findVoiceMentorThreads,
  startVoiceMentor,
  useFakeLumaEnvironment,
} from "../../../test/helpers/voice-mentor";
import {
  connectVoiceSocket,
  listenForVoiceSockets,
  type VoiceSocket,
} from "../../../test/helpers/voice-sockets";

import {
  FORWARDED_SIGNAL_CASES,
  LEARNER_CHUNK_BYTES,
  LEARNER_SIGNALS,
  LESSON_ACCESS_ACTORS,
  LESSON_ACCESS_CASES,
  LESSON_ACCESS_OUTCOMES,
  RECONNECT_INTRUDERS,
  REJECTED_RECONNECT_CASES,
  TTS_TEXT,
  UNKNOWN_SESSION_RUN_ID,
  VOICE_CONFIGURATION_CASES,
} from "./audio-voice-mentor-sessions.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { TenantTest } from "test/factory/tenant.factory";

type LessonAccessActor = (typeof LESSON_ACCESS_ACTORS)[keyof typeof LESSON_ACCESS_ACTORS];
type LearnerSignal = (typeof LEARNER_SIGNALS)[keyof typeof LEARNER_SIGNALS];
type ReconnectIntruder = (typeof RECONNECT_INTRUDERS)[keyof typeof RECONNECT_INTRUDERS];

const LEARNER_PASSWORD = "Voice-mentor-sessions-e2e-1!";

describe("Voice mentor sessions over voice sockets (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let baseDb: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let apiOrigin: string;
  let fakeLuma: FakeLumaVoice;
  let restoreEnvironment: () => void;
  let runAsTenant: <T>(tenant: UUIDType, work: () => Promise<T>) => Promise<T>;
  const openSockets: VoiceSocket[] = [];
  /** Luma hands out a fresh run ID per session; sessions left over from earlier tests keep theirs. */
  let sessionRunId: string;

  beforeAll(async () => {
    fakeLuma = await startFakeLumaVoice();
    restoreEnvironment = useFakeLumaEnvironment(fakeLuma);
    const e2e = await createE2ETest({ useDbProxy: true, useOrderedVoiceSockets: true });

    app = e2e.app;
    baseDb = e2e.db;
    db = app.get(DB);
    dbAdmin = e2e.dbAdmin;
    tenantId = e2e.defaultTenantId;
    runAsTenant = e2e.runAsTenant;
    apiOrigin = await listenForVoiceSockets(app);
  });

  beforeEach(async () => {
    sessionRunId = `run-${randomUUID()}`;
    fakeLuma.reset();
    await truncateAllTables(dbAdmin, baseDb);
  });

  afterEach(async () => {
    for (const socket of openSockets.splice(0)) socket.disconnect();
    fakeLuma.reset();
    await truncateAllTables(dbAdmin, baseDb);
  });

  afterAll(async () => {
    await app.close();
    await fakeLuma.close();
    restoreEnvironment();
  });

  const runInTenant = <T>(work: () => Promise<T>) => runAsTenant(tenantId, work);

  const arrangeOtherTenant = async () => {
    const otherTenant = await createTenantFactory(dbAdmin).create();
    await runAsTenant(otherTenant.id, () => createSettingsFactory(db).create({ userId: null }));

    return otherTenant;
  };

  const arrangeLearner = (tenant: { id: UUIDType } = { id: tenantId }) =>
    runAsTenant(tenant.id, () =>
      createUserFactory(db)
        .withCredentials({ password: LEARNER_PASSWORD })
        .withUserSettings(db)
        .create({ tenantId: tenant.id }),
    );

  const arrangeAdmin = () =>
    runInTenant(() =>
      createUserFactory(db)
        .withCredentials({ password: LEARNER_PASSWORD })
        .withAdminSettings(db)
        .create({ tenantId }),
    );

  const connectAs = async (
    user: Awaited<ReturnType<typeof arrangeLearner>>,
    tenant?: TenantTest,
  ) => {
    const socket = await connectVoiceSocket(apiOrigin, await cookieFor(user, app, tenant?.host));
    openSockets.push(socket);

    return socket;
  };

  const arrangeEnrolledLearnerSocket = async () => {
    const lesson = await runInTenant(() => arrangeVoiceMentorLesson(db));
    const learner = await arrangeLearner();
    await runInTenant(() =>
      createStudentCourseFactory(db).create({ studentId: learner.id, courseId: lesson.courseId }),
    );

    return { lesson, learner, socket: await connectAs(learner) };
  };

  /** Seeds the lesson and the user that the access case describes, connected to the API. */
  const arrangeLessonAccess = (actor: LessonAccessActor) =>
    match(actor)
      .with(LESSON_ACCESS_ACTORS.ENROLLED_STUDENT, () => arrangeEnrolledLearnerSocket())
      .with(LESSON_ACCESS_ACTORS.FREEMIUM_VISITOR, async () => {
        const lesson = await runInTenant(() => arrangeVoiceMentorLesson(db, { freemium: true }));
        const learner = await arrangeLearner();

        return { lesson, learner, socket: await connectAs(learner) };
      })
      .with(LESSON_ACCESS_ACTORS.COURSE_ADMIN, async () => {
        const lesson = await runInTenant(() => arrangeVoiceMentorLesson(db));
        const learner = await arrangeAdmin();

        return { lesson, learner, socket: await connectAs(learner) };
      })
      .with(LESSON_ACCESS_ACTORS.UNENROLLED_STUDENT, async () => {
        const lesson = await runInTenant(() => arrangeVoiceMentorLesson(db));
        const learner = await arrangeLearner();

        return { lesson, learner, socket: await connectAs(learner) };
      })
      .with(LESSON_ACCESS_ACTORS.OTHER_TENANT_STUDENT, async () => {
        const otherTenant = await arrangeOtherTenant();
        const lesson = await runAsTenant(otherTenant.id, () =>
          arrangeVoiceMentorLesson(db, { freemium: true }),
        );
        const learner = await arrangeLearner();

        return { lesson, learner, socket: await connectAs(learner) };
      })
      .exhaustive();

  const sendLearnerSignal = (socket: VoiceSocket, signal: LearnerSignal) =>
    match(signal)
      .with(LEARNER_SIGNALS.AUDIO_CHUNK, () =>
        socket.send(VOICE_SOCKET_EVENT.AUDIO_CHUNK, {
          meta: { seq: 1, sr: 16_000, samples: 2, ts_ms: 20.8 },
          bytes: Buffer.from(LEARNER_CHUNK_BYTES),
        }),
      )
      .with(LEARNER_SIGNALS.SPEECH_START, () =>
        socket.send(VOICE_SOCKET_EVENT.CLIENT_SPEECH_START, {
          sessionRunId,
          boundarySeq: 3,
          tsMs: 120.9,
          lastAudioSeq: 0,
        }),
      )
      .with(LEARNER_SIGNALS.SPEECH_END, () =>
        socket.send(VOICE_SOCKET_EVENT.CLIENT_SPEECH_END, {
          sessionRunId,
          boundarySeq: 3,
          tsMs: 120.9,
          lastAudioSeq: 0,
        }),
      )
      .with(LEARNER_SIGNALS.TTS_TRIGGER, () =>
        socket.send(VOICE_SOCKET_EVENT.TRIGGER_TTS, { payload: { content: TTS_TEXT } }),
      )
      .with(LEARNER_SIGNALS.STOP, () => socket.send(VOICE_SOCKET_EVENT.STOP_AUDIO))
      .exhaustive();

  const expectedLumaArgs = (signal: LearnerSignal, expectedPayload: object) =>
    match(signal)
      .with(LEARNER_SIGNALS.AUDIO_CHUNK, () => [expectedPayload, Buffer.from(LEARNER_CHUNK_BYTES)])
      .with(LEARNER_SIGNALS.SPEECH_START, LEARNER_SIGNALS.SPEECH_END, () => [
        { ...expectedPayload, sessionRunId },
      ])
      .with(LEARNER_SIGNALS.TTS_TRIGGER, LEARNER_SIGNALS.STOP, () => [expectedPayload])
      .exhaustive();

  /** Connects the user who tries to take over the learner's session run, and the run ID they use. */
  const arrangeReconnectIntruder = (intruder: ReconnectIntruder) =>
    match(intruder)
      .with(RECONNECT_INTRUDERS.UNKNOWN_RUN, async () => ({
        socket: await connectAs(await arrangeLearner()),
        attemptedRunId: UNKNOWN_SESSION_RUN_ID,
      }))
      .with(RECONNECT_INTRUDERS.OTHER_LEARNER, async () => ({
        socket: await connectAs(await arrangeLearner()),
        attemptedRunId: sessionRunId,
      }))
      .with(RECONNECT_INTRUDERS.OTHER_TENANT_LEARNER, async () => {
        const otherTenant = await arrangeOtherTenant();
        const intruder = await arrangeLearner(otherTenant);

        return { socket: await connectAs(intruder, otherTenant), attemptedRunId: sessionRunId };
      })
      .exhaustive();

  it.each(LESSON_ACCESS_CASES)("$behaviour", async ({ actor, outcome }) => {
    const { lesson, learner, socket } = await arrangeLessonAccess(actor);

    startVoiceMentor(socket, lesson.lessonId);

    await match(outcome)
      .with(LESSON_ACCESS_OUTCOMES.OPENS_LUMA_SESSION, async () => {
        const startMessage = await fakeLuma.waitForMessage(
          socket.sessionId,
          LUMA_SOCKET_EMIT_EVENTS.START_AUDIO,
        );

        expect(fakeLuma.findConnection(socket.sessionId)).toMatchObject({
          apiKey: fakeLuma.apiKey,
          currentSocketUser: { userId: learner.id, lessonId: lesson.lessonId },
        });
        expect(startMessage.args).toEqual([
          {
            type: "audio.start",
            audioAction: "VOICE_MENTOR",
            language: SUPPORTED_LANGUAGES.EN,
            preset: "male",
            meta: { sr: 16_000, channels: 1, format: "pcm_s16le" },
            transcriptionMode: "realtime_stream",
          },
        ]);
        expect(
          await runInTenant(() => findVoiceMentorThreads(db, learner.id, lesson.aiMentorLessonId)),
        ).toEqual([{ id: expect.any(String), status: THREAD_STATUS.ACTIVE }]);
      })
      .with(LESSON_ACCESS_OUTCOMES.DENIED, async () => {
        expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO)).toEqual({
          translationKey: "common.toast.noAccess",
          voiceAction: VOICE_ACTION.VOICE_MENTOR,
        });
        expect(fakeLuma.findConnection(socket.sessionId)).toBeUndefined();
      })
      .exhaustive();
  });

  it.each(VOICE_CONFIGURATION_CASES)("$behaviour", async ({ lesson, expectedVoice }) => {
    const configuredLesson = await runInTenant(() =>
      arrangeVoiceMentorLesson(db, { freemium: true, ...lesson }),
    );
    const socket = await connectAs(await arrangeLearner());

    startVoiceMentor(socket, configuredLesson.lessonId);

    const startMessage = await fakeLuma.waitForMessage(
      socket.sessionId,
      LUMA_SOCKET_EMIT_EVENTS.START_AUDIO,
    );
    expect(startMessage.args).toEqual([
      {
        type: "audio.start",
        audioAction: "VOICE_MENTOR",
        language: SUPPORTED_LANGUAGES.EN,
        ...expectedVoice,
        meta: { sr: 16_000, channels: 1, format: "pcm_s16le" },
        transcriptionMode: "realtime_stream",
      },
    ]);
  });

  it("tells the learner voice is unavailable when Luma is not configured", async () => {
    const { lesson, socket } = await arrangeEnrolledLearnerSocket();
    process.env.LUMA_BASE_URL = "";

    try {
      startVoiceMentor(socket, lesson.lessonId);

      expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.STOP_AUDIO)).toEqual({
        translationKey: "adminCourseView.toast.lumaNotConfigured",
        voiceAction: VOICE_ACTION.VOICE_MENTOR,
      });
      expect(fakeLuma.connections).toEqual([]);
    } finally {
      process.env.LUMA_BASE_URL = fakeLuma.baseURL;
    }
  });

  it("relays Luma's start confirmation to the learner", async () => {
    const { lesson, socket } = await arrangeEnrolledLearnerSocket();

    startVoiceMentor(socket, lesson.lessonId);
    await fakeLuma.waitForMessage(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.START_AUDIO);
    const confirmation = await fakeLuma.confirmAudioStarted(socket.sessionId, sessionRunId);

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.AUDIO_STARTED)).toEqual(confirmation);
  });

  it("signs a voice session and forwards voice entitlement decisions until cutoff", async () => {
    const origin = "http://127.0.0.1:57358";
    await app.get(InstallationSigningService).register(origin);
    const { lesson, socket, learner } = await arrangeEnrolledLearnerSocket();
    await arrangeStartedVoiceMentor(socket, fakeLuma, lesson.lessonId, sessionRunId);
    const auth = fakeLuma.connections[0].socket.handshake.auth;
    expect(auth.tenantId).toBe(tenantId);
    const { keyId, publicKey } = await app.get(InstallationSigningService).discovery();
    const [version, issuer, nonce, signature] = String(auth.voiceProof).split(".");
    expect([version, issuer]).toEqual(["v1", keyId]);
    const payload = JSON.stringify([
      "voice-start:v1",
      origin,
      keyId,
      tenantId,
      learner.id,
      socket.sessionId,
      auth.voiceTimestamp,
      nonce,
    ]);
    expect(
      verify(
        null,
        Buffer.from(payload),
        createPublicKey({ format: "jwk", key: { kty: "OKP", crv: "Ed25519", x: publicKey } }),
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);
    const event = LUMA_SOCKET_LISTEN_EVENTS.AUDIO_ENTITLEMENT;
    await fakeLuma.sendToSession(socket.sessionId, event, { state: "unknown" });
    for (const [index, state] of ["active", "warning", "grace", "blocked"].entries()) {
      await fakeLuma.sendToSession(socket.sessionId, event, { state });
      expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.ENTITLEMENT, index + 1)).toEqual({
        state,
      });
    }
    await fakeLuma.waitForDisconnect(socket.sessionId);
  });

  it("keeps one Luma session and one conversation when the learner restarts the same lesson", async () => {
    const { lesson, learner, socket } = await arrangeEnrolledLearnerSocket();

    await arrangeStartedVoiceMentor(socket, fakeLuma, lesson.lessonId, sessionRunId);
    startVoiceMentor(socket, lesson.lessonId);
    socket.send(VOICE_SOCKET_EVENT.TRIGGER_TTS, { payload: { content: TTS_TEXT } });
    await fakeLuma.waitForMessage(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.TRIGGER_TTS);

    expect(fakeLuma.connections).toHaveLength(1);
    expect(fakeLuma.messagesOf(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.START_AUDIO)).toHaveLength(
      1,
    );
    expect(
      await runInTenant(() => findVoiceMentorThreads(db, learner.id, lesson.aiMentorLessonId)),
    ).toHaveLength(1);
  });

  it.each(FORWARDED_SIGNAL_CASES)("$behaviour", async ({ signal, lumaEvent, expectedPayload }) => {
    const { lesson, socket } = await arrangeEnrolledLearnerSocket();
    await arrangeStartedVoiceMentor(socket, fakeLuma, lesson.lessonId, sessionRunId);

    sendLearnerSignal(socket, signal);

    const forwarded = await fakeLuma.waitForMessage(socket.sessionId, lumaEvent);
    expect(forwarded.args).toEqual(expectedLumaArgs(signal, expectedPayload));
  });

  it("closes the Luma session and clears the learner's session when voice is cancelled", async () => {
    const { lesson, socket } = await arrangeEnrolledLearnerSocket();
    await arrangeStartedVoiceMentor(socket, fakeLuma, lesson.lessonId, sessionRunId);

    socket.send(VOICE_SOCKET_EVENT.CANCEL_AUDIO);

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.SESSION_METADATA_CLEARED)).toEqual({
      clientId: socket.sessionId,
    });
    await fakeLuma.waitForDisconnect(socket.sessionId);
    expect(
      fakeLuma
        .messagesOf(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.AUDIO_STOP)
        .map((message) => message.args),
    ).toEqual([[{ type: "audio.stop" }]]);
  });

  it("resumes the learner's Luma session on a new socket after a dropped connection", async () => {
    const { lesson, learner, socket } = await arrangeEnrolledLearnerSocket();
    await arrangeStartedVoiceMentor(socket, fakeLuma, lesson.lessonId, sessionRunId);
    const originalSessionId = socket.sessionId;
    socket.disconnect();
    const resumedSocket = await connectAs(learner);

    const resumed = await resumedSocket.sendWithAck(VOICE_SOCKET_EVENT.AUDIO_RECONNECT, {
      sessionRunId,
      attempt: 1,
    });

    expect(resumed).toBe(true);
    expect(await resumedSocket.waitForMessage(VOICE_SOCKET_EVENT.AUDIO_RECOVERY_STARTED)).toEqual({
      attempt: 1,
    });
    const reconnectRequest = await fakeLuma.waitForMessage(
      originalSessionId,
      LUMA_SOCKET_EMIT_EVENTS.AUDIO_RECONNECT,
    );
    expect(reconnectRequest.args).toEqual([
      { type: "audio.reconnect", sessionRunId, lastSentAudioSeq: 0, attempt: 1 },
    ]);

    const recovery = await fakeLuma.confirmRecovery(originalSessionId, sessionRunId, 1);
    expect(await resumedSocket.waitForMessage(VOICE_SOCKET_EVENT.AUDIO_RECOVERED)).toEqual(
      recovery,
    );
    sendLearnerSignal(resumedSocket, LEARNER_SIGNALS.AUDIO_CHUNK);
    await fakeLuma.waitForMessage(originalSessionId, LUMA_SOCKET_EMIT_EVENTS.AUDIO_CHUNK);
    expect(fakeLuma.connections).toHaveLength(1);
  });

  it.each(REJECTED_RECONNECT_CASES)("$behaviour", async ({ intruder }) => {
    const { lesson, socket } = await arrangeEnrolledLearnerSocket();
    await arrangeStartedVoiceMentor(socket, fakeLuma, lesson.lessonId, sessionRunId);
    const { socket: intruderSocket, attemptedRunId } = await arrangeReconnectIntruder(intruder);

    const resumed = await intruderSocket.sendWithAck(VOICE_SOCKET_EVENT.AUDIO_RECONNECT, {
      sessionRunId: attemptedRunId,
      attempt: 1,
    });

    expect(resumed).toBe(false);
    expect(await intruderSocket.waitForMessage(VOICE_SOCKET_EVENT.AUDIO_RECONNECT_ERROR)).toEqual({
      type: VOICE_SOCKET_EVENT.AUDIO_RECONNECT_ERROR,
      sessionId: intruderSocket.sessionId,
      sessionRunId: attemptedRunId,
      attempt: 1,
      code: "AUDIO_SESSION_NOT_FOUND",
    });
    expect(fakeLuma.messagesOf(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.AUDIO_RECONNECT)).toEqual(
      [],
    );
    sendLearnerSignal(socket, LEARNER_SIGNALS.AUDIO_CHUNK);
    await fakeLuma.waitForMessage(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.AUDIO_CHUNK);
  });
});
