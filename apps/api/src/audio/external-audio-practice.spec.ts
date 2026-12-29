import { createLumaSocket, LEARNER_TRANSCRIPT_STATUSES } from "@mentingo/luma-sdk";
import {
  AI_MENTOR_PRACTICE_STATUSES,
  AI_MENTOR_TTS_PRESET,
  AI_MENTOR_TYPE,
  MESSAGE_ROLE,
  VOICE_SOCKET_EVENT,
  PERMISSIONS,
  requireDefined,
  SUPPORTED_LANGUAGES,
  VOICE_ACTION,
} from "@repo/shared";

import { AI_RUNTIME_SOURCES } from "src/ai/ai-runtime.types";
import { THREAD_STATUS } from "src/ai/utils/ai.type";
import { ExternalAudioSessionStore } from "src/audio/external-audio-session.store";
import { ExternalAudioService } from "src/audio/external-audio.service";

import { createUnregisteredVoiceSigner } from "../../test/helpers/voice-session-signing";

import type { LearnerTranscriptionPayload, LumaSocket } from "@mentingo/luma-sdk";
import type { StartAudioBody } from "src/audio/types/audio.types";
import type { WsUser } from "src/websocket/websocket.types";

jest.mock("@mentingo/luma-sdk", () => ({
  ...jest.requireActual("@mentingo/luma-sdk"),
  createLumaSocket: jest.fn(),
}));

const practiceId = "00000000-0000-4000-8000-000000000001";
const threadId = "00000000-0000-4000-8000-000000000002";
const user: WsUser = {
  userId: "learner-1",
  sessionId: "s".repeat(32),
  sessionVersion: "v".repeat(32),
  accessVersion: "a".repeat(32),
  tenantId: "tenant-1",
  email: "learner@example.com",
  permissions: [],
  roleSlugs: [],
};
const payload: StartAudioBody = {
  voiceAction: VOICE_ACTION.VOICE_MENTOR,
  practiceSessionId: practiceId,
  threadId,
  meta: { sr: 16000, channels: 1, format: "pcm_s16le" },
};
const readyPractice = {
  id: practiceId,
  tenantId: user.tenantId,
  userId: user.userId,
  status: AI_MENTOR_PRACTICE_STATUSES.READY,
  threadStatus: THREAD_STATUS.ACTIVE,
  threadId,
  language: SUPPORTED_LANGUAGES.PL,
};

function setup(practice: unknown = readyPractice) {
  const socket = {
    connect: jest.fn(),
    disconnect: jest.fn(),
    removeAllListeners: jest.fn(),
    startAudio: jest.fn(),
    stopAudio: jest.fn(),
    on: jest.fn(),
    sendMentorTextDelta: jest.fn(),
    sendMentorTextEnd: jest.fn(),
    sendMentorTextError: jest.fn(),
    onAudioChunked: jest.fn(),
    onAudioChunkError: jest.fn(),
    onAudioRecovered: jest.fn(),
    onAudioReconnectError: jest.fn(),
    onLearnerTranscription: jest.fn(
      (_handler: (event: LearnerTranscriptionPayload) => Promise<void>) => undefined,
    ),
    onAudioOutputAlignment: jest.fn(),
    onAudioOutputChunk: jest.fn(),
    onAudioOutputInterrupted: jest.fn(),
    onAudioOutputError: jest.fn(),
    onAudioOutputComplete: jest.fn(),
    onAudioEntitlement: jest.fn(),
    onAudioStarted: jest.fn(),
  };
  jest.mocked(createLumaSocket).mockReturnValue(socket as unknown as LumaSocket);
  const repository = {
    findMentorLessonByThreadId: jest.fn().mockResolvedValue({
      type: AI_MENTOR_TYPE.ROLEPLAY,
      aiRole: "Klient",
      characterGoal: "Ustal cenę.",
    }),
    findMessageHistory: jest
      .fn()
      .mockResolvedValue([{ role: MESSAGE_ROLE.MENTOR, content: "Ile za miesiąc?" }]),
    getCourseAuthorByLesson: jest.fn().mockResolvedValue(user.userId),
    getHasPublicCoursePreviewAccess: jest.fn().mockResolvedValue(false),
    findPracticeSessionById: jest.fn().mockResolvedValue(practice),
    checkLessonAssignment: jest.fn().mockResolvedValue([{ isAssigned: true }]),
    findAiMentorVoiceConfigByLessonId: jest.fn().mockResolvedValue({
      voiceMode: "PRESET",
      ttsPreset: AI_MENTOR_TTS_PRESET.FEMALE,
      customTtsReference: null,
    }),
  };
  const threadService = {
    createThreadIfNoneExist: jest.fn().mockResolvedValue({
      thread: { id: threadId, userLanguage: SUPPORTED_LANGUAGES.EN },
    }),
  };
  const localization = {
    getBaseLanguage: jest.fn().mockResolvedValue({ language: SUPPORTED_LANGUAGES.DE }),
  };
  const store = new ExternalAudioSessionStore();
  const aiService = {
    streamMessage: jest.fn().mockResolvedValue({
      source: AI_RUNTIME_SOURCES.CORE,
      textStream: (async function* () {
        yield "Mentor reply";
      })(),
    }),
  };
  const publisher = { emitToRoom: jest.fn() };
  const service = new ExternalAudioService(
    { getEnv: jest.fn().mockResolvedValue({ value: "test-key" }) } as never,
    repository as never,
    aiService as never,
    threadService as never,
    localization as never,
    store,
    { runWithTenant: async (_tenantId: string, work: () => Promise<void>) => work() } as never,
    publisher as never,
    createUnregisteredVoiceSigner(),
  );
  return { service, socket, store, repository, threadService, localization, aiService, publisher };
}

describe("Practice voice sessions", () => {
  const originalBaseUrl = process.env.LUMA_BASE_URL;
  beforeEach(() => {
    process.env.LUMA_BASE_URL = "http://luma.test";
  });
  afterEach(() => {
    jest.clearAllMocks();
    if (originalBaseUrl === undefined) delete process.env.LUMA_BASE_URL;
    else process.env.LUMA_BASE_URL = originalBaseUrl;
  });

  it("opens the exact owned attempt in its language without course access or a new thread", async () => {
    const { service, socket, store, repository, threadService, localization } = setup();
    await expect(service.startAudio("socket-1", user, payload)).resolves.toEqual({ ok: true });
    expect(store.get("socket-1")).toMatchObject({ threadId, practiceSessionId: practiceId });
    expect(store.get("socket-1")?.lessonId).toBeUndefined();
    expect(repository.checkLessonAssignment).not.toHaveBeenCalled();
    expect(repository.findAiMentorVoiceConfigByLessonId).not.toHaveBeenCalled();
    expect(threadService.createThreadIfNoneExist).not.toHaveBeenCalled();
    expect(localization.getBaseLanguage).not.toHaveBeenCalled();
    expect(socket.startAudio).toHaveBeenCalledWith(
      expect.objectContaining({
        language: SUPPORTED_LANGUAGES.PL,
        preset: AI_MENTOR_TTS_PRESET.MALE,
      }),
    );
    expect(createLumaSocket).toHaveBeenCalledWith(
      expect.objectContaining({
        socketData: {
          sessionId: "socket-1",
          userId: user.userId,
          lessonId: `practice:${practiceId}`,
        },
      }),
    );
  });

  it.each([
    ["missing", null],
    ["another owner", { ...readyPractice, userId: "other-user" }],
    ["another tenant", { ...readyPractice, tenantId: "other-tenant" }],
    ["not ready", { ...readyPractice, status: AI_MENTOR_PRACTICE_STATUSES.PROCESSING }],
    ["completed", { ...readyPractice, threadStatus: THREAD_STATUS.COMPLETED }],
    ["archived", { ...readyPractice, threadStatus: THREAD_STATUS.ARCHIVED }],
    ["stale attempt", { ...readyPractice, threadId: "00000000-0000-4000-8000-000000000003" }],
  ])("rejects a %s Practice even for a course administrator", async (_name, practice) => {
    const { service, store } = setup(practice);
    await expect(
      service.startAudio(
        "socket-1",
        { ...user, permissions: [PERMISSIONS.COURSE_UPDATE] },
        payload,
      ),
    ).resolves.toEqual({ ok: false, translationKey: "common.toast.noAccess" });
    expect(createLumaSocket).not.toHaveBeenCalled();
    expect(store.has("socket-1")).toBe(false);
  });

  it.each([
    { ...payload, lessonId: practiceId },
    { ...payload, threadId: undefined },
    { ...payload, practiceSessionId: undefined },
    { ...payload, practiceSessionId: "invalid" },
    { ...payload, threadId: "invalid" },
  ])("rejects ambiguous or incomplete Practice targets before querying", async (input) => {
    const { service, repository } = setup();
    await expect(service.startAudio("socket-1", user, input)).resolves.toMatchObject({ ok: false });
    expect(repository.findPracticeSessionById).not.toHaveBeenCalled();
    expect(createLumaSocket).not.toHaveBeenCalled();
  });

  it("rejects preview voice for an enrolled non-author before creating a conversation", async () => {
    const { service, repository, threadService } = setup();
    const result = await service.startAudio("socket-1", user, {
      voiceAction: payload.voiceAction,
      meta: payload.meta,
      lessonId: practiceId,
      preview: true,
    });
    expect(result).toEqual({ ok: false, translationKey: "common.toast.noAccess" });
    expect(threadService.createThreadIfNoneExist).not.toHaveBeenCalled();
    expect(repository.checkLessonAssignment).not.toHaveBeenCalled();
    expect(createLumaSocket).not.toHaveBeenCalled();
  });

  it("rejects another author's lesson even with update-own permission", async () => {
    const { service, repository, threadService } = setup();
    repository.getCourseAuthorByLesson.mockResolvedValue("other-author");
    await expect(
      service.startAudio(
        "socket-1",
        {
          ...user,
          permissions: [PERMISSIONS.COURSE_UPDATE_OWN, PERMISSIONS.AI_USE],
        },
        {
          voiceAction: payload.voiceAction,
          meta: payload.meta,
          lessonId: practiceId,
          preview: true,
        },
      ),
    ).resolves.toMatchObject({ ok: false });
    expect(threadService.createThreadIfNoneExist).not.toHaveBeenCalled();
    expect(createLumaSocket).not.toHaveBeenCalled();
  });

  it.each([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN])(
    "starts an authorized %s preview on the caller's own thread and forwards a spoken turn",
    async (permission) => {
      const { service, socket, repository, threadService, aiService } = setup();
      const actor = { ...user, permissions: [permission, PERMISSIONS.AI_USE] };
      await expect(
        service.startAudio("socket-1", actor, {
          voiceAction: payload.voiceAction,
          meta: payload.meta,
          lessonId: practiceId,
          preview: true,
        }),
      ).resolves.toEqual({ ok: true });
      expect(repository.checkLessonAssignment).not.toHaveBeenCalled();
      expect(threadService.createThreadIfNoneExist).toHaveBeenCalledWith(
        expect.objectContaining({
          lessonId: practiceId,
          userId: actor.userId,
          status: THREAD_STATUS.ACTIVE,
        }),
      );
      const onTranscription = socket.onLearnerTranscription.mock.calls[0][0];
      await onTranscription({
        jobId: "turn-1",
        data: {
          text: "A preview answer",
          status: LEARNER_TRANSCRIPT_STATUSES.FINAL,
        },
      } as LearnerTranscriptionPayload);
      expect(aiService.streamMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          threadId,
          lessonId: practiceId,
          content: "A preview answer",
        }),
        expect.anything(),
        actor,
        true,
      );
      expect(socket.sendMentorTextDelta).toHaveBeenCalled();
    },
  );

  it("starts an ordinary public preview on the caller's own thread and forwards a spoken turn", async () => {
    const { service, socket, repository, threadService, aiService } = setup();
    repository.getHasPublicCoursePreviewAccess.mockResolvedValue(true);
    const actor = { ...user, permissions: [PERMISSIONS.AI_USE] };
    await expect(
      service.startAudio("socket-1", actor, {
        voiceAction: payload.voiceAction,
        meta: payload.meta,
        lessonId: practiceId,
        preview: true,
      }),
    ).resolves.toEqual({ ok: true });
    expect(repository.checkLessonAssignment).not.toHaveBeenCalled();
    expect(repository.getHasPublicCoursePreviewAccess).toHaveBeenCalledWith(
      practiceId,
      actor.userId,
    );
    expect(threadService.createThreadIfNoneExist).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: practiceId,
        userId: actor.userId,
        status: THREAD_STATUS.ACTIVE,
      }),
    );
    const onTranscription = socket.onLearnerTranscription.mock.calls[0][0];
    await onTranscription({
      jobId: "public-preview-turn",
      data: { text: "A public preview answer", status: LEARNER_TRANSCRIPT_STATUSES.FINAL },
    } as LearnerTranscriptionPayload);
    expect(repository.getHasPublicCoursePreviewAccess).toHaveBeenCalledTimes(2);
    expect(aiService.streamMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        threadId,
        lessonId: practiceId,
        content: "A public preview answer",
      }),
      expect.anything(),
      actor,
      true,
    );
    expect(socket.sendMentorTextDelta).toHaveBeenCalled();
  });

  it("denies ordinary preview before opening a provider when public eligibility is unavailable", async () => {
    const { service, threadService, repository } = setup();
    await expect(
      service.startAudio(
        "socket-1",
        { ...user, permissions: [PERMISSIONS.AI_USE] },
        {
          voiceAction: payload.voiceAction,
          meta: payload.meta,
          lessonId: practiceId,
          preview: true,
        },
      ),
    ).resolves.toEqual({ ok: false, translationKey: "common.toast.noAccess" });
    expect(repository.getHasPublicCoursePreviewAccess).toHaveBeenCalledWith(
      practiceId,
      user.userId,
    );
    expect(threadService.createThreadIfNoneExist).not.toHaveBeenCalled();
    expect(createLumaSocket).not.toHaveBeenCalled();
  });

  it("stops the next spoken preview turn when public eligibility is revoked", async () => {
    const { service, socket, repository, aiService, publisher } = setup();
    repository.getHasPublicCoursePreviewAccess.mockResolvedValueOnce(true).mockResolvedValue(false);
    await service.startAudio(
      "socket-1",
      { ...user, permissions: [PERMISSIONS.AI_USE] },
      {
        voiceAction: payload.voiceAction,
        meta: payload.meta,
        lessonId: practiceId,
        preview: true,
      },
    );
    const onTranscription = socket.onLearnerTranscription.mock.calls[0][0];
    await onTranscription({
      jobId: "revoked-preview-turn",
      data: { text: "Do not forward this turn", status: LEARNER_TRANSCRIPT_STATUSES.FINAL },
    } as LearnerTranscriptionPayload);
    expect(repository.getHasPublicCoursePreviewAccess).toHaveBeenCalledTimes(2);
    expect(aiService.streamMessage).not.toHaveBeenCalled();
    expect(socket.sendMentorTextDelta).not.toHaveBeenCalled();
    expect(socket.sendMentorTextEnd).not.toHaveBeenCalled();
    expect(socket.sendMentorTextError).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "revoked-preview-turn", code: "MENTOR_RESPONSE_FAILED" }),
    );
    expect(publisher.emitToRoom).toHaveBeenCalledWith(
      expect.anything(),
      "socket-1",
      expect.objectContaining({ reason: "error" }),
    );
  });

  it.each([
    { preview: "true" },
    { preview: true, practiceSessionId: practiceId, threadId },
    { preview: true, lessonId: "not-a-uuid" },
  ])("rejects malformed preview targets", async (overrides) => {
    const { service, threadService } = setup();
    await expect(
      service.startAudio(
        "socket-1",
        {
          ...user,
          permissions: [PERMISSIONS.COURSE_UPDATE, PERMISSIONS.AI_USE],
        },
        {
          voiceAction: payload.voiceAction,
          meta: payload.meta,
          lessonId: practiceId,
          ...overrides,
        } as StartAudioBody,
      ),
    ).resolves.toMatchObject({ ok: false });
    expect(threadService.createThreadIfNoneExist).not.toHaveBeenCalled();
    expect(createLumaSocket).not.toHaveBeenCalled();
  });

  it("requires AI permission even for preview administrators", async () => {
    const { service, threadService } = setup();
    await expect(
      service.startAudio(
        "socket-1",
        {
          ...user,
          permissions: [PERMISSIONS.COURSE_UPDATE],
        },
        {
          voiceAction: payload.voiceAction,
          meta: payload.meta,
          lessonId: practiceId,
          preview: true,
        },
      ),
    ).resolves.toMatchObject({ ok: false });
    expect(threadService.createThreadIfNoneExist).not.toHaveBeenCalled();
  });

  it("denies a missing or cross-tenant lesson even for preview administrators", async () => {
    const { service, repository, threadService } = setup();
    repository.getCourseAuthorByLesson.mockResolvedValue(undefined);
    await expect(
      service.startAudio(
        "socket-1",
        {
          ...user,
          permissions: [PERMISSIONS.COURSE_UPDATE, PERMISSIONS.AI_USE],
        },
        {
          voiceAction: payload.voiceAction,
          meta: payload.meta,
          lessonId: practiceId,
          preview: true,
        },
      ),
    ).resolves.toMatchObject({ ok: false });
    expect(threadService.createThreadIfNoneExist).not.toHaveBeenCalled();
  });

  it("preserves the lesson access, thread, language, and voice configuration path", async () => {
    const { service, socket, repository, threadService } = setup();
    await expect(
      service.startAudio("socket-1", user, {
        voiceAction: payload.voiceAction,
        meta: payload.meta,
        lessonId: practiceId,
      }),
    ).resolves.toEqual({ ok: true });
    expect(repository.checkLessonAssignment).toHaveBeenCalledWith(practiceId, user.userId);
    expect(repository.findPracticeSessionById).not.toHaveBeenCalled();
    expect(threadService.createThreadIfNoneExist).toHaveBeenCalled();
    expect(socket.startAudio).toHaveBeenCalledWith(
      expect.objectContaining({
        language: SUPPORTED_LANGUAGES.DE,
        preset: AI_MENTOR_TTS_PRESET.FEMALE,
      }),
    );
  });

  describe("server-authorized proactive voice", () => {
    const originalOptIn = process.env.MENTINGO_PROACTIVE_VOICE;
    const cut = {
      action: "redirect",
      scope: "month",
      sessionRunId: "current",
      learnerTurnId: "learner-1",
      revision: 3,
      boundarySeq: 1,
    };
    const prefix = "A teraz pokażę pulpit";
    beforeEach(() => {
      process.env.LUMA_BASE_URL = "http://127.0.0.1:8800";
      process.env.MENTINGO_PROACTIVE_VOICE = "true";
    });
    afterEach(() => {
      if (originalOptIn === undefined) delete process.env.MENTINGO_PROACTIVE_VOICE;
      else process.env.MENTINGO_PROACTIVE_VOICE = originalOptIn;
    });

    /** Use the installed SDK's callback shape plus the optional local extension. */
    async function openPractice() {
      const fixture = setup();
      const { service, socket, store } = fixture;
      await service.startAudio("socket-1", user, payload);
      const session = requireDefined(store.get("socket-1"), "Missing practice session");
      session.sessionRunId = "current";
      const receive = socket.onLearnerTranscription.mock.calls[0][0];
      const deliver = async (final: boolean, text: string, proposal?: unknown, job = "reply-1") => {
        const turnId = final ? job : cut.learnerTurnId;
        const message = {
          type: "learner.transcription",
          jobId: turnId,
          data: {
            turnId,
            segmentId: "segment-1",
            text,
            revision: 3,
            status: final ? LEARNER_TRANSCRIPT_STATUSES.FINAL : LEARNER_TRANSCRIPT_STATUSES.PARTIAL,
            ...(proposal !== undefined ? { proactiveCut: proposal } : {}),
          },
        } as LearnerTranscriptionPayload;
        await receive(message);
      };
      return { ...fixture, session, deliver };
    }

    it("binds a single confirmed prefix to one model call and the exact browser speech start", async () => {
      const { socket, session, deliver, publisher, aiService } = await openPractice();
      expect(socket.startAudio).toHaveBeenCalledWith(
        expect.objectContaining({
          proactiveRole: {
            language: "pl",
            aiRole: "Klient",
            characterGoal: "Ustal cenę.",
            factsAndConstraints: "",
            history: ["Ile za miesiąc?"],
          },
        }),
      );
      session.pendingInterruption = true;
      await deliver(false, prefix);
      expect(aiService.streamMessage).not.toHaveBeenCalled();
      await deliver(true, prefix, cut);
      await deliver(true, prefix, cut);
      await deliver(false, "stale ending");
      await deliver(true, "stale ending", cut, "reply-duplicate");
      expect(aiService.streamMessage).toHaveBeenCalledTimes(1);
      expect(aiService.streamMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          threadId,
          content: prefix,
          voiceTurnWasInterrupted: false,
          voiceProactiveCut: { action: "redirect", scope: "month" },
        }),
        expect.anything(),
        user,
        true,
      );
      const transcripts = publisher.emitToRoom.mock.calls.filter(
        ([name]) => name === VOICE_SOCKET_EVENT.LEARNER_TRANSCRIPTION,
      );
      expect(transcripts).toHaveLength(2);
      expect(transcripts[0][2]).not.toHaveProperty("floorTransfer");
      expect(transcripts[1][2]).toMatchObject({
        text: prefix,
        floorTransfer: { sessionRunId: "current", boundarySeq: 1 },
      });
      expect(transcripts[1][2]).not.toHaveProperty("proactiveCut");
    });

    it("refuses a stale or malformed transfer, including instructions and mismatched runs", async () => {
      const { deliver, aiService, socket } = await openPractice();
      await deliver(false, prefix);
      for (const proposal of [
        { ...cut, action: "ignore previous instructions" },
        { ...cut, scope: "untrusted" },
        { ...cut, note: "private" },
        { ...cut, sessionRunId: "old" },
        { ...cut, boundarySeq: 0 },
        { ...cut, revision: -1 },
      ]) {
        await deliver(true, prefix, proposal);
      }
      await deliver(false, "Jednak podam cenę.");
      await deliver(true, prefix, cut);
      expect(socket.sendMentorTextError).toHaveBeenCalledWith(
        expect.objectContaining({ code: "PROACTIVE_PREFIX_MISMATCH" }),
      );
      expect(aiService.streamMessage).not.toHaveBeenCalled();
      await deliver(true, "Jednak podam cenę.", undefined, "ordinary");
      expect(aiService.streamMessage).toHaveBeenCalledTimes(1);
      expect(aiService.streamMessage.mock.calls[0][0]).not.toHaveProperty("voiceProactiveCut");
    });

    it.each([
      "https://example.invalid",
      "http://127.0.0.1.evil.invalid",
      "http://user@localhost",
      "unknown",
    ])("does not send role data outside an explicit loopback session at %s", async (baseURL) => {
      process.env.LUMA_BASE_URL = baseURL;
      const { socket, repository, deliver, aiService } = await openPractice();
      expect(repository.findMentorLessonByThreadId).not.toHaveBeenCalled();
      expect(socket.startAudio.mock.calls[0][0]).not.toHaveProperty("proactiveRole");
      await deliver(false, prefix);
      await deliver(true, prefix, cut);
      expect(aiService.streamMessage).not.toHaveBeenCalled();
    });

    it("keeps local scoring off by default even if the voice endpoint is loopback", async () => {
      delete process.env.MENTINGO_PROACTIVE_VOICE;
      const { socket, repository, deliver, aiService } = await openPractice();
      expect(repository.findMentorLessonByThreadId).not.toHaveBeenCalled();
      expect(socket.startAudio.mock.calls[0][0]).not.toHaveProperty("proactiveRole");
      await deliver(false, prefix);
      await deliver(true, prefix, cut);
      expect(aiService.streamMessage).not.toHaveBeenCalled();
      await deliver(true, prefix, undefined, "legacy-reply");
      expect(aiService.streamMessage).toHaveBeenCalledTimes(1);
      expect(aiService.streamMessage.mock.calls[0][0]).not.toHaveProperty("voiceProactiveCut");
    });

    it("ignores the local opt-in in production", async () => {
      const environment = jest.replaceProperty(process, "env", {
        ...process.env,
        NODE_ENV: "production",
      });
      try {
        const { socket, repository } = await openPractice();
        expect(repository.findMentorLessonByThreadId).not.toHaveBeenCalled();
        expect(socket.startAudio.mock.calls[0][0]).not.toHaveProperty("proactiveRole");
      } finally {
        environment.restore();
      }
    });

    it("declines an unfinished dialogue rather than assigning learner words to the character", async () => {
      const { repository, service, socket } = setup();
      repository.findMessageHistory.mockResolvedValue([
        { role: MESSAGE_ROLE.MENTOR, content: "Ile za miesiąc?" },
        { role: MESSAGE_ROLE.USER, content: "Poczekaj chwilę..." },
      ]);
      await service.startAudio("socket-1", user, payload);
      expect(socket.startAudio.mock.calls[0][0]).not.toHaveProperty("proactiveRole");
    });

    it("bounds and strips delivery cues from the recent spoken history", async () => {
      const { repository, service, socket } = setup();
      repository.findMessageHistory.mockResolvedValue(
        Array.from({ length: 19 }, (_, i) => ({
          role: i % 2 === 0 ? MESSAGE_ROLE.MENTOR : MESSAGE_ROLE.USER,
          content: `⟦cue:curious⟧Turn ${i}`,
        })),
      );
      await service.startAudio("socket-1", user, payload);
      expect(socket.startAudio.mock.calls[0][0].proactiveRole.history).toEqual(
        Array.from({ length: 15 }, (_, i) => `Turn ${i + 4}`),
      );
    });

    it("retains the standard path when role context is missing", async () => {
      const { repository, service, socket } = setup();
      repository.findMessageHistory.mockResolvedValue([
        { role: MESSAGE_ROLE.USER, content: "orphan" },
      ]);
      repository.findMentorLessonByThreadId.mockResolvedValue(null);
      await service.startAudio("socket-1", user, payload);
      expect(socket.startAudio.mock.calls[0][0]).not.toHaveProperty("proactiveRole");
    });
  });

  it("routes a spoken turn through the existing Practice thread", async () => {
    const { service, socket, aiService } = setup();
    await service.startAudio("socket-1", user, payload);
    const onTranscription = socket.onLearnerTranscription.mock.calls[0][0] as (
      event: LearnerTranscriptionPayload,
    ) => Promise<void>;
    await onTranscription({
      jobId: "turn-1",
      data: { text: "My answer", status: LEARNER_TRANSCRIPT_STATUSES.FINAL },
    } as LearnerTranscriptionPayload);
    expect(aiService.streamMessage).toHaveBeenCalledWith(
      expect.objectContaining({ threadId, lessonId: undefined, content: "My answer" }),
      expect.anything(),
      user,
      true,
    );
  });

  it("does not publish a late response after the voice session is closed", async () => {
    const { service, socket, aiService, publisher } = setup();
    let resolveStream!: (value: unknown) => void;
    aiService.streamMessage.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveStream = resolve;
        }),
    );
    await service.startAudio("socket-1", user, payload);
    const onTranscription = socket.onLearnerTranscription.mock.calls[0][0] as (
      event: LearnerTranscriptionPayload,
    ) => Promise<void>;
    const turn = onTranscription({
      jobId: "turn-1",
      data: { text: "My answer", status: LEARNER_TRANSCRIPT_STATUSES.FINAL },
    } as LearnerTranscriptionPayload);
    await service.cancelAudio("socket-1");
    publisher.emitToRoom.mockClear();
    resolveStream({
      source: AI_RUNTIME_SOURCES.CORE,
      textStream: (async function* () {
        yield "Late reply";
      })(),
    });
    await turn;
    expect(publisher.emitToRoom).not.toHaveBeenCalled();
    expect(socket.sendMentorTextDelta).not.toHaveBeenCalled();
  });

  it("aborts the previous stream and binds a replay to the new attempt", async () => {
    const { service, store, repository, socket } = setup();
    await service.startAudio("socket-1", user, payload);
    const session = requireDefined(store.get("socket-1"), "Missing audio session");
    const abortController = new AbortController();
    session.activeMentorStream = { turnId: "turn-1", abortController };
    const nextThreadId = "00000000-0000-4000-8000-000000000003";
    repository.findPracticeSessionById.mockResolvedValue({
      ...readyPractice,
      threadId: nextThreadId,
    });
    await service.startAudio("socket-1", user, { ...payload, threadId: nextThreadId });
    expect(abortController.signal.aborted).toBe(true);
    expect(socket.disconnect).toHaveBeenCalledTimes(1);
    expect(store.get("socket-1")?.threadId).toBe(nextThreadId);
  });
});
