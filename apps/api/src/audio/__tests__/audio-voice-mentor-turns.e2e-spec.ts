import { randomUUID } from "node:crypto";

import {
  LEARNER_TRANSCRIPT_STATUSES,
  LUMA_MENTOR_STREAM_EVENT_TYPES,
  LUMA_SOCKET_EMIT_EVENTS,
  LUMA_SOCKET_LISTEN_EVENTS,
} from "@mentingo/luma-sdk";
import { VOICE_SOCKET_EVENT } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { match } from "ts-pattern";

import { AI_MENTOR_RAG_EMBEDDING_DIMENSIONS } from "src/ai/ai-runtime.constants";
import { AI_RUNTIME_SOURCES } from "src/ai/ai-runtime.types";
import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { MESSAGE_ROLE } from "src/ai/utils/ai.type";
import { DB } from "src/storage/db/db.providers";
import { aiMentorThreadMessages, studentCourses } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createStudentCourseFactory } from "../../../test/factory/student-course.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { startFakeLumaVoice, type FakeLumaVoice } from "../../../test/helpers/fake-luma-voice";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import {
  arrangeStartedVoiceMentor,
  arrangeVoiceMentorLesson,
  findVoiceMentorThreads,
  useFakeLumaEnvironment,
} from "../../../test/helpers/voice-mentor";
import {
  connectVoiceSocket,
  listenForVoiceSockets,
  type VoiceSocket,
} from "../../../test/helpers/voice-sockets";

import {
  LEARNER_UTTERANCE,
  MENTOR_REPLY,
  MENTOR_REPLY_DELTAS,
  MENTOR_TURN_FAILURE_CASES,
  MENTOR_TURN_FAILURES,
} from "./audio-voice-mentor-turns.scenarios";

import type { LearnerTranscriptStatus, LearnerTranscriptionPayload } from "@mentingo/luma-sdk";
import type { INestApplication } from "@nestjs/common";
import type { AiRuntimeSource } from "src/ai/ai-runtime.types";
import type { DatabasePg, UUIDType } from "src/common";

type MentorTurnFailure = (typeof MENTOR_TURN_FAILURES)[keyof typeof MENTOR_TURN_FAILURES];

const LEARNER_PASSWORD = "Voice-mentor-turns-e2e-1!";

async function* streamDeltas(deltas: readonly string[]) {
  for (const delta of deltas) yield delta;
}

describe("Voice mentor turns over voice sockets (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let baseDb: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let apiOrigin: string;
  let fakeLuma: FakeLumaVoice;
  let restoreEnvironment: () => void;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;
  let streamMentorChat: jest.SpiedFunction<AiRuntimeService["streamMentorChat"]>;
  let createEmbedding: jest.SpiedFunction<AiRuntimeService["createEmbedding"]>;
  let sessionRunId: string;
  const openSockets: VoiceSocket[] = [];

  beforeAll(async () => {
    fakeLuma = await startFakeLumaVoice();
    restoreEnvironment = useFakeLumaEnvironment(fakeLuma);
    const e2e = await createE2ETest({ useDbProxy: true, useOrderedVoiceSockets: true });

    app = e2e.app;
    baseDb = e2e.db;
    db = app.get(DB);
    dbAdmin = e2e.dbAdmin;
    tenantId = e2e.defaultTenantId;
    runInTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);
    apiOrigin = await listenForVoiceSockets(app);

    const aiRuntimeService = app.get(AiRuntimeService);
    streamMentorChat = jest.spyOn(aiRuntimeService, "streamMentorChat");
    createEmbedding = jest.spyOn(aiRuntimeService, "createEmbedding");
  });

  const answerWith = (source: AiRuntimeSource) =>
    streamMentorChat.mockImplementation(async () => ({
      source,
      textStream: streamDeltas(MENTOR_REPLY_DELTAS),
    }));

  beforeEach(async () => {
    sessionRunId = `run-${randomUUID()}`;
    streamMentorChat.mockReset();
    answerWith(AI_RUNTIME_SOURCES.LUMA);
    createEmbedding.mockReset();
    createEmbedding.mockResolvedValue(new Array(AI_MENTOR_RAG_EMBEDDING_DIMENSIONS).fill(0));
    fakeLuma.reset();
    await truncateAllTables(dbAdmin, baseDb);
  });

  afterEach(async () => {
    for (const socket of openSockets.splice(0)) socket.disconnect();
    fakeLuma.reset();
    await truncateAllTables(dbAdmin, baseDb);
  });

  afterAll(async () => {
    streamMentorChat.mockRestore();
    createEmbedding.mockRestore();
    await app.close();
    await fakeLuma.close();
    restoreEnvironment();
  });

  const arrangeVoiceTurn = async () => {
    const lesson = await runInTenant(() => arrangeVoiceMentorLesson(db));
    const learner = await runInTenant(() =>
      createUserFactory(db)
        .withCredentials({ password: LEARNER_PASSWORD })
        .withUserSettings(db)
        .create({ tenantId }),
    );
    await runInTenant(() =>
      createStudentCourseFactory(db).create({ studentId: learner.id, courseId: lesson.courseId }),
    );
    const socket = await connectVoiceSocket(apiOrigin, await cookieFor(learner, app));
    openSockets.push(socket);
    await arrangeStartedVoiceMentor(socket, fakeLuma, lesson.lessonId, sessionRunId);

    return { lesson, learner, socket };
  };

  /** Sends what Luma emits once its transcription provider recognised learner speech. */
  const transcribeLearnerSpeech = (
    socket: VoiceSocket,
    jobId: string,
    status: LearnerTranscriptStatus,
    text = LEARNER_UTTERANCE,
  ) => {
    const payload: LearnerTranscriptionPayload = {
      type: LUMA_MENTOR_STREAM_EVENT_TYPES.LEARNER_TRANSCRIPTION,
      sessionId: socket.sessionId,
      jobId,
      tsMs: 1_000,
      data: { text, turnId: `${jobId}-turn`, segmentId: `${jobId}-segment`, revision: 1, status },
    };

    return fakeLuma.sendToSession(
      socket.sessionId,
      LUMA_SOCKET_LISTEN_EVENTS.LEARNER_TRANSCRIPTION,
      payload,
    );
  };

  const findConversationMessages = async (learnerId: UUIDType, aiMentorLessonId: UUIDType) =>
    runInTenant(async () => {
      const [thread] = await findVoiceMentorThreads(db, learnerId, aiMentorLessonId);

      return db
        .select({ role: aiMentorThreadMessages.role, content: aiMentorThreadMessages.content })
        .from(aiMentorThreadMessages)
        .where(eq(aiMentorThreadMessages.threadId, thread.id))
        .orderBy(aiMentorThreadMessages.createdAt);
    });

  const joinedMentorDeltas = (socket: VoiceSocket) =>
    socket
      .messagesOf(VOICE_SOCKET_EVENT.MENTOR_RESPONSE_DELTA)
      .map((payload) => (payload instanceof Object && "text" in payload ? payload.text : ""))
      .join("");

  const arrangeMentorTurnFailure = (
    failure: MentorTurnFailure,
    learnerId: UUIDType,
    courseId: UUIDType,
  ) =>
    match(failure)
      .with(MENTOR_TURN_FAILURES.PROVIDER_FAILS, async () => {
        streamMentorChat.mockRejectedValue(new Error("Mentor provider is unavailable"));
      })
      .with(MENTOR_TURN_FAILURES.ENROLMENT_REVOKED, () =>
        runInTenant(async () => {
          await db
            .delete(studentCourses)
            .where(
              and(eq(studentCourses.studentId, learnerId), eq(studentCourses.courseId, courseId)),
            );
        }),
      )
      .exhaustive();

  it("answers the learner's spoken question and stores the exchange in the lesson conversation", async () => {
    const { lesson, learner, socket } = await arrangeVoiceTurn();

    await transcribeLearnerSpeech(socket, "job-1", LEARNER_TRANSCRIPT_STATUSES.FINAL);

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.LEARNER_TRANSCRIPTION)).toEqual({
      text: LEARNER_UTTERANCE,
      jobId: "job-1",
      turnId: "job-1-turn",
      segmentId: "job-1-segment",
      revision: 1,
      status: LEARNER_TRANSCRIPT_STATUSES.FINAL,
    });
    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.MENTOR_RESPONSE_COMPLETED)).toEqual({
      text: MENTOR_REPLY,
      jobId: "job-1",
      reason: "complete",
    });
    expect(joinedMentorDeltas(socket)).toBe(MENTOR_REPLY);
    expect(streamMentorChat).toHaveBeenCalledWith(
      expect.objectContaining({ voiceSessionId: socket.sessionId }),
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(await findConversationMessages(learner.id, lesson.aiMentorLessonId)).toEqual([
      { role: MESSAGE_ROLE.USER, content: LEARNER_UTTERANCE },
      { role: MESSAGE_ROLE.MENTOR, content: MENTOR_REPLY },
    ]);
    expect(
      fakeLuma.messagesOf(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.MENTOR_TEXT_DELTA),
    ).toEqual([]);
  });

  it("hands a Core mentor reply to Luma to be spoken", async () => {
    const { socket } = await arrangeVoiceTurn();
    answerWith(AI_RUNTIME_SOURCES.CORE);

    await transcribeLearnerSpeech(socket, "job-core", LEARNER_TRANSCRIPT_STATUSES.FINAL);
    await socket.waitForMessage(VOICE_SOCKET_EVENT.MENTOR_RESPONSE_COMPLETED);

    const spokenDeltas = fakeLuma
      .messagesOf(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.MENTOR_TEXT_DELTA)
      .map((message) => message.args[0]);
    expect(spokenDeltas).toEqual([
      { type: "mentor.text.delta", seq: 1, text: "Start by ", jobId: "job-core" },
      { type: "mentor.text.delta", seq: 2, text: "asking what ", jobId: "job-core" },
      { type: "mentor.text.delta", seq: 3, text: "they need.", jobId: "job-core" },
    ]);
    expect(
      (await fakeLuma.waitForMessage(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.MENTOR_TEXT_END))
        .args,
    ).toEqual([{ type: "mentor.text.end", jobId: "job-core", reason: "complete" }]);
  });

  it("shows partial transcriptions without starting a mentor turn", async () => {
    const { socket } = await arrangeVoiceTurn();

    await transcribeLearnerSpeech(
      socket,
      "job-partial",
      LEARNER_TRANSCRIPT_STATUSES.PARTIAL,
      "How should",
    );
    await transcribeLearnerSpeech(socket, "job-final", LEARNER_TRANSCRIPT_STATUSES.FINAL);
    await socket.waitForMessage(VOICE_SOCKET_EVENT.MENTOR_RESPONSE_COMPLETED);

    expect(socket.messagesOf(VOICE_SOCKET_EVENT.LEARNER_TRANSCRIPTION)).toMatchObject([
      { text: "How should", jobId: "job-partial", status: LEARNER_TRANSCRIPT_STATUSES.PARTIAL },
      { text: LEARNER_UTTERANCE, jobId: "job-final", status: LEARNER_TRANSCRIPT_STATUSES.FINAL },
    ]);
    expect(streamMentorChat).toHaveBeenCalledTimes(1);
    expect(socket.messagesOf(VOICE_SOCKET_EVENT.MENTOR_RESPONSE_COMPLETED)).toEqual([
      { text: MENTOR_REPLY, jobId: "job-final", reason: "complete" },
    ]);
  });

  it.each(MENTOR_TURN_FAILURE_CASES)("$behaviour", async ({ failure }) => {
    const { lesson, learner, socket } = await arrangeVoiceTurn();
    await arrangeMentorTurnFailure(failure, learner.id, lesson.courseId);

    await transcribeLearnerSpeech(socket, "job-failed", LEARNER_TRANSCRIPT_STATUSES.FINAL);

    expect(await socket.waitForMessage(VOICE_SOCKET_EVENT.MENTOR_RESPONSE_COMPLETED)).toEqual({
      text: "",
      jobId: "job-failed",
      reason: "error",
    });
    expect(
      (await fakeLuma.waitForMessage(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.MENTOR_TEXT_ERROR))
        .args,
    ).toEqual([
      {
        type: "mentor.text.error",
        jobId: "job-failed",
        code: "MENTOR_RESPONSE_FAILED",
        message: "Mentor response failed",
        retryable: false,
      },
    ]);
    expect(await findConversationMessages(learner.id, lesson.aiMentorLessonId)).toEqual([]);
  });
});
