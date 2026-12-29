import {
  AUDIO_ENTITLEMENT_STATES,
  createLumaSocket,
  LUMA_AUDIO_ACTIONS,
  LUMA_AUDIO_FORMATS,
  EXTERNAL_AUDIO_CLIENT_RECONNECT_GRACE_MS,
  EXTERNAL_AUDIO_MAX_BUFFERED_CHUNKS,
  EXTERNAL_AUDIO_MAX_RECOVERY_ATTEMPTS,
  EXTERNAL_AUDIO_OPERATION,
  EXTERNAL_AUDIO_RECOVERY_STATE,
  EXTERNAL_AUDIO_RECOVERY_TIMEOUT_MS,
  EXTERNAL_AUDIO_TERMINAL_RECOVERY_ERROR_CODES,
  LUMA_SOCKET_MESSAGE_TYPES,
  type AudioChunkPayload,
  type AudioChunkedPayload,
  type AudioStartedPayload,
  type AudioOutputErrorPayload,
  type AudioOutputCompletePayload,
  type AudioOutputAlignmentPayload,
  type AudioOutputChunkPayload,
  type AudioOutputInterruptedPayload,
  type AudioProtocolErrorPayload,
  type AudioReconnectPayload,
  type AudioRecoveryPayload,
  type AudioStopPayload,
  type ClientSpeechBoundaryPayload as LumaClientSpeechBoundaryPayload,
  type LearnerTranscriptionPayload,
  LEARNER_TRANSCRIPT_STATUSES,
  type StartAudioPayload,
  TRANSCRIPTION_MODES,
} from "@mentingo/luma-sdk";
import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  AI_MENTOR_PRACTICE_STATUSES,
  AI_MENTOR_TYPE,
  MESSAGE_ROLE,
  AI_MENTOR_TTS_PRESET,
  AI_MENTOR_VOICE_MODE,
  PERMISSIONS,
  SUPPORTED_LANGUAGES,
  VOICE_ACTION,
  VOICE_SOCKET_EVENT,
} from "@repo/shared";
import { validate as isUuid } from "uuid";

import { AI_RUNTIME_SOURCES } from "src/ai/ai-runtime.types";
import { AiRepository } from "src/ai/repositories/ai.repository";
import { AiService } from "src/ai/services/ai.service";
import { ThreadService } from "src/ai/services/thread.service";
import { canPreviewAiMentorLesson } from "src/ai/utils/ai-mentor-preview-access";
import { OPENAI_MODELS, THREAD_STATUS } from "src/ai/utils/ai.type";
import { stripVoiceControlTags, VoiceMarkupDisplayParser } from "src/ai/utils/voiceControlTags";
import { ExternalAudioSessionStore } from "src/audio/external-audio-session.store";
import { isProactiveVoiceLocal, parseProactiveCut } from "src/audio/utils/proactive-voice";
import { hasAnyPermission } from "src/common/permissions/permission.utils";
import { EnvService } from "src/env/services/env.service";
import { InstallationSigningService } from "src/integration/installation-signing.service";
import { LocalizationService } from "src/localization/localization.service";
import { ENTITY_TYPE } from "src/localization/localization.types";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { REALTIME_PUBLISHER, type RealtimePublisher } from "src/websocket/realtime.publisher";

import type {
  AudioOutputAlignmentEventPayload,
  ClientSpeechBoundaryPayload,
  MentorResponseDeltaEventPayload,
  MentorResponseCompletedEventPayload,
  LearnerTranscriptionEventPayload,
  PcmChunkMeta,
  SupportedLanguages,
} from "@repo/shared";
import type { AiVoiceDeliveryContext } from "src/ai/ai-chat.types";
import type { SendTTSTriggerBody, StartAudioBody } from "src/audio/types/audio.types";
import type {
  ExternalAudioChunkOperation,
  ExternalAudioSession,
  ExternalAudioSpeechBoundaryOperation,
} from "src/audio/types/external-audio-session.types";
import type {
  ExternalAudioStartResult,
  VoiceMentorProactiveRole,
  VoiceMentorSessionContext,
  VoiceMentorStartConfig,
} from "src/audio/types/external-audio.types";
import type { UUIDType } from "src/common";
import type { WsUser } from "src/websocket/websocket.types";

type VoiceMentorSocketHandlers = {
  connect: () => void;
  disconnect: () => void;
  audioStarted: (payload: AudioStartedPayload) => void;
  audioChunked: (payload: AudioChunkedPayload) => void;
  audioChunkError: (payload: AudioProtocolErrorPayload) => void;
  audioRecovered: (payload: AudioRecoveryPayload) => void;
  audioReconnectError: (payload: AudioProtocolErrorPayload) => void;
  learnerTranscription: (payload: LearnerTranscriptionPayload) => Promise<void>;
  audioOutputAlignment: (payload: AudioOutputAlignmentPayload) => void;
  audioOutputChunk: (payload: AudioOutputChunkPayload) => void;
  audioOutputInterrupted: (payload: AudioOutputInterruptedPayload) => void;
  audioOutputError: (payload: AudioOutputErrorPayload) => void;
  audioOutputComplete: (payload: AudioOutputCompletePayload) => void;
};

@Injectable()
export class ExternalAudioService {
  private readonly logger = new Logger(ExternalAudioService.name);
  private static readonly MENTOR_DELTA_FLUSH_MAX_CHARS = 140;

  constructor(
    private readonly envService: EnvService,
    private readonly aiRepository: AiRepository,
    private readonly aiService: AiService,
    private readonly threadService: ThreadService,
    private readonly localizationService: LocalizationService,
    private readonly sessionStore: ExternalAudioSessionStore,
    private readonly tenantDbRunner: TenantDbRunnerService,
    @Inject(REALTIME_PUBLISHER) private readonly realtimePublisher: RealtimePublisher,
    private readonly installationSigningService: InstallationSigningService,
  ) {}

  async startAudio(
    sessionId: string,
    currentUser: WsUser,
    payload: StartAudioBody,
  ): Promise<ExternalAudioStartResult> {
    switch (payload.voiceAction) {
      case VOICE_ACTION.VOICE_MENTOR:
        return this.startAudioForVoiceMentor(sessionId, currentUser, payload);
      default:
        return { ok: false, translationKey: "common.toast.somethingWentWrong" };
    }
  }

  async audioChunk(sessionId: string, meta: PcmChunkMeta, bytes: Buffer): Promise<boolean> {
    const session = this.sessionStore.get(sessionId);
    if (!session) {
      return false;
    }

    const audioChunkPayload: AudioChunkPayload = {
      type: LUMA_SOCKET_MESSAGE_TYPES.AUDIO_CHUNK,
      meta: {
        seq: meta.seq,
        sr: meta.sr,
        samples: meta.samples,
        tsMs: Math.trunc(meta.ts_ms),
      },
    };

    const operation = {
      type: EXTERNAL_AUDIO_OPERATION.CHUNK,
      payload: audioChunkPayload,
      bytes: Buffer.from(bytes),
    } as const;

    if (
      !session.unacknowledgedChunks.has(meta.seq) &&
      session.unacknowledgedChunks.size >= EXTERNAL_AUDIO_MAX_BUFFERED_CHUNKS
    ) {
      this.failRecovery(session, "AUDIO_SEQUENCE_RECOVERY_BUFFER_FULL");
      return false;
    }

    session.unacknowledgedChunks.set(meta.seq, operation);
    if (session.recoveryState === EXTERNAL_AUDIO_RECOVERY_STATE.RECOVERING) {
      session.deferredOperations.push(operation);
      return true;
    }

    if (!session.socket.connected) {
      session.deferredOperations.push(operation);
      this.beginRecovery(session);
      return true;
    }

    this.sendChunkOperation(session, operation);
    return true;
  }

  async clientSpeechStart(
    sessionId: string,
    payload: ClientSpeechBoundaryPayload,
  ): Promise<boolean> {
    const session = this.sessionStore.get(sessionId);
    if (!session) {
      return false;
    }

    const boundary: LumaClientSpeechBoundaryPayload = {
      type: LUMA_SOCKET_MESSAGE_TYPES.CLIENT_SPEECH_START,
      sessionRunId: payload.sessionRunId,
      boundarySeq: payload.boundarySeq,
      tsMs: Math.trunc(payload.tsMs),
      lastAudioSeq: payload.lastAudioSeq,
    };
    this.sendOrDeferBoundary(session, {
      type: EXTERNAL_AUDIO_OPERATION.SPEECH_START,
      payload: boundary,
    });
    this.aiService.prepareVoiceTemplates();
    return true;
  }

  async clientSpeechEnd(sessionId: string, payload: ClientSpeechBoundaryPayload): Promise<boolean> {
    const session = this.sessionStore.get(sessionId);
    if (!session) {
      return false;
    }

    const boundary: LumaClientSpeechBoundaryPayload = {
      type: LUMA_SOCKET_MESSAGE_TYPES.CLIENT_SPEECH_END,
      sessionRunId: payload.sessionRunId,
      boundarySeq: payload.boundarySeq,
      tsMs: Math.trunc(payload.tsMs),
      lastAudioSeq: payload.lastAudioSeq,
    };
    this.sendOrDeferBoundary(session, {
      type: EXTERNAL_AUDIO_OPERATION.SPEECH_END,
      payload: boundary,
    });
    return true;
  }

  hasSession(sessionId: string): boolean {
    return this.sessionStore.has(sessionId);
  }

  reconnectAudio(sessionId: string, currentUser: WsUser, payload: AudioReconnectPayload): boolean {
    const session = this.sessionStore.findBySessionRunId(payload.sessionRunId);
    if (
      !session ||
      session.currentUser.userId !== currentUser.userId ||
      session.currentUser.tenantId !== currentUser.tenantId
    ) {
      return false;
    }

    if (session.clientDisconnectTimeout) {
      clearTimeout(session.clientDisconnectTimeout);
      session.clientDisconnectTimeout = null;
    }

    this.sessionStore.rebind(session, sessionId);
    session.recoveryAttempt = Math.max(session.recoveryAttempt, payload.attempt - 1);
    this.beginRecovery(session);
    this.requestRecovery(session);
    return true;
  }

  handleClientDisconnect(sessionId: string): boolean {
    const session = this.sessionStore.get(sessionId);
    if (!session) {
      return false;
    }

    if (session.clientDisconnectTimeout) {
      clearTimeout(session.clientDisconnectTimeout);
    }
    session.clientDisconnectTimeout = setTimeout(() => {
      this.clearSession(session.sessionId);
    }, EXTERNAL_AUDIO_CLIENT_RECONNECT_GRACE_MS);
    return true;
  }

  async stopAudio(sessionId: string): Promise<void> {
    const session = this.sessionStore.get(sessionId);
    if (session) {
      session.socket.stopAudio(this.buildStopAudioPayload());
    }
  }

  async cancelAudio(sessionId: string): Promise<void> {
    const session = this.sessionStore.get(sessionId);
    if (session) {
      session.socket.stopAudio(this.buildStopAudioPayload());
    }

    this.clearSession(sessionId);
  }

  clearSession(sessionId: string): void {
    const session = this.sessionStore.get(sessionId);
    if (!session) {
      return;
    }

    session.activeMentorStream?.abortController.abort();
    this.clearRecoveryTimers(session);
    session.socket.removeAllListeners();
    session.socket.disconnect();
    this.sessionStore.delete(sessionId);
  }

  async triggerTTS(sessionId: string, payload: SendTTSTriggerBody) {
    const session = this.sessionStore.get(sessionId);
    if (session) {
      session.pendingTtsTrigger = true;
      session.socket.sendTTSTrigger(payload);
      return true;
    }

    return false;
  }

  /** Start only an authorized voice session. Client input cannot supply role data. */
  private async startAudioForVoiceMentor(
    sessionId: string,
    currentUser: WsUser,
    payload: StartAudioBody,
  ): Promise<ExternalAudioStartResult> {
    const context = await this.resolveVoiceMentorContext(payload, currentUser);
    if (!context) {
      return { ok: false, translationKey: "common.toast.noAccess" };
    }

    const existingSession = this.sessionStore.get(sessionId);
    if (existingSession) {
      if (
        existingSession.threadId === context.threadId &&
        existingSession.currentUser.userId === currentUser.userId &&
        existingSession.currentUser.tenantId === currentUser.tenantId
      ) {
        return { ok: true };
      }
      await this.cancelAudio(sessionId);
    }

    const apiKey = await this.envService
      .getEnv("LUMA_API_KEY")
      .then((result) => result.value)
      .catch((error: unknown) => {
        if (error instanceof NotFoundException) return process.env.LUMA_API_KEY;
        throw error;
      });
    const baseURL = process.env.LUMA_BASE_URL;

    if (!apiKey || !baseURL) {
      this.logger.warn(`Missing Luma config for external session ${sessionId}`);
      return { ok: false, translationKey: "adminCourseView.toast.lumaNotConfigured" };
    }

    const voiceStartConfig = this.resolveVoiceStartConfig(context.voiceConfig);
    const proactiveRole = isProactiveVoiceLocal(baseURL)
      ? await this.resolveProactiveRole(context)
      : undefined;

    const proof = await this.installationSigningService.signVoiceSession(
      currentUser.tenantId,
      currentUser.userId,
      sessionId,
    );
    const socketOptions = {
      tenantId: currentUser.tenantId,
      apiKey,
      baseURL,
      socketData: {
        sessionId,
        userId: currentUser.userId,
        // Identify Practice in Luma logs through its existing lesson metadata field.
        lessonId: payload.lessonId ?? `practice:${payload.practiceSessionId}`,
      },
    };
    const socket = createLumaSocket(proof ? { ...socketOptions, ...proof } : socketOptions);

    const session: ExternalAudioSession = {
      sessionId,
      socket,
      currentUser,
      threadId: context.threadId,
      lessonId: payload.lessonId,
      preview: payload.preview,
      practiceSessionId: payload.practiceSessionId,
      userId: currentUser.userId,
      sessionRunId: null,
      ...(proactiveRole
        ? {
            proactive: {
              currentPartial: null,
              completedJobs: new Set<string>(),
              consumedLearnerTurns: new Set<string>(),
            },
          }
        : {}),
      recoveryState: EXTERNAL_AUDIO_RECOVERY_STATE.CONNECTED,
      recoveryAttempt: 0,
      recoveryRequestPending: false,
      lastSentAudioSeq: -1,
      unacknowledgedChunks: new Map(),
      deferredOperations: [],
      recoveryTimeout: null,
      recoveryRetryTimeout: null,
      clientDisconnectTimeout: null,
      activeTurnId: null,
      pendingTtsTrigger: false,
      audioOutputErrors: new Map(),
      pendingInterruption: false,
      interruptedTurnIds: new Set(),
      activeMentorStream: null,
    };

    this.registerVoiceMentorHandlers(session);
    this.sessionStore.set(session);

    socket.connect();
    const request = {
      ...this.buildStartAudioPayload(payload, context.language, voiceStartConfig),
      ...(proactiveRole ? { proactiveRole } : {}),
    };
    socket.startAudio(request);

    return { ok: true };
  }

  /** Read the authorized roleplay and the actual conversation. Never invent an opening question. */
  private async resolveProactiveRole(
    context: VoiceMentorSessionContext,
  ): Promise<VoiceMentorProactiveRole | undefined> {
    const { threadId, language } = context;
    if (language !== SUPPORTED_LANGUAGES.EN && language !== SUPPORTED_LANGUAGES.PL) return;
    try {
      const lesson = await this.aiRepository.findMentorLessonByThreadId(threadId, language);
      if (lesson?.type !== AI_MENTOR_TYPE.ROLEPLAY) return;
      const aiRole = lesson.aiRole?.trim();
      const characterGoal = lesson.characterGoal?.trim();
      if (!aiRole || !characterGoal) return;
      const factsAndConstraints = [lesson.factsAndConstraints, lesson.additionalInstructions]
        .filter(Boolean)
        .join("\n")
        .trim();
      const messages = await this.aiRepository.findMessageHistory(threadId, false);
      const recent = messages.slice(-15);
      if (recent.length % 2 === 0 && recent[0]?.role === MESSAGE_ROLE.USER) recent.shift();
      const history: string[] = [];
      for (const [index, message] of recent.entries()) {
        const expected = index % 2 === 0 ? MESSAGE_ROLE.MENTOR : MESSAGE_ROLE.USER;
        const text = stripVoiceControlTags(message.content).trim();
        if (message.role !== expected || !text) return;
        history.push(text);
      }
      if (history.length > 0 && history.length % 2 === 0) return;
      if (
        [aiRole, characterGoal, factsAndConstraints, ...history].some((text) => text.length > 4096)
      )
        return;
      const role = { language, aiRole, characterGoal, factsAndConstraints, history };
      if (Buffer.byteLength(JSON.stringify(role), "utf8") > 26000) return;
      return role;
    } catch {
      this.logger.warn("Optional local voice profile unavailable. Continuing with standard turns.");
      return;
    }
  }

  private async resolveVoiceMentorContext(
    payload: StartAudioBody,
    currentUser: WsUser,
  ): Promise<VoiceMentorSessionContext | null> {
    if (payload.preview !== undefined && typeof payload.preview !== "boolean") return null;
    if (payload.practiceSessionId !== undefined || payload.threadId !== undefined) {
      if (
        payload.lessonId !== undefined ||
        payload.preview !== undefined ||
        typeof payload.practiceSessionId !== "string" ||
        !isUuid(payload.practiceSessionId) ||
        typeof payload.threadId !== "string" ||
        !isUuid(payload.threadId)
      )
        return null;

      const practice = await this.aiRepository.findPracticeSessionById(payload.practiceSessionId);
      if (
        !practice ||
        practice.userId !== currentUser.userId ||
        practice.tenantId !== currentUser.tenantId ||
        practice.status !== AI_MENTOR_PRACTICE_STATUSES.READY ||
        practice.threadStatus !== THREAD_STATUS.ACTIVE ||
        practice.threadId !== payload.threadId
      )
        return null;

      return {
        threadId: practice.threadId,
        language: practice.language as SupportedLanguages,
      };
    }

    if (typeof payload.lessonId !== "string" || !isUuid(payload.lessonId)) return null;
    if (!(await this.canStartLessonVoice(payload.lessonId, payload.preview, currentUser)))
      return null;

    const { thread } = await this.threadService.createThreadIfNoneExist({
      lessonId: payload.lessonId,
      userId: currentUser.userId,
      userLanguage: SUPPORTED_LANGUAGES.EN,
      status: THREAD_STATUS.ACTIVE,
    });
    const { language } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.LESSON,
      payload.lessonId,
      thread.userLanguage as SupportedLanguages,
    );
    const voiceConfig = await this.aiRepository.findAiMentorVoiceConfigByLessonId(
      payload.lessonId,
      language,
    );
    return { threadId: thread.id, language, voiceConfig };
  }

  private registerVoiceMentorHandlers(session: ExternalAudioSession): void {
    const { socket } = session;
    const handlers = this.createVoiceMentorSocketHandlers(session);

    socket.onAudioEntitlement((payload) => {
      if (
        this.sessionStore.get(session.sessionId) !== session ||
        !Object.values(AUDIO_ENTITLEMENT_STATES).includes(payload?.state)
      )
        return;
      this.realtimePublisher.emitToRoom(VOICE_SOCKET_EVENT.ENTITLEMENT, session.sessionId, {
        state: payload.state,
      });
      if (payload.state === AUDIO_ENTITLEMENT_STATES.BLOCKED) this.clearSession(session.sessionId);
    });
    socket.on("connect", handlers.connect);
    socket.on("disconnect", handlers.disconnect);
    socket.onAudioChunked(handlers.audioChunked);
    socket.onAudioChunkError(handlers.audioChunkError);
    socket.onAudioRecovered(handlers.audioRecovered);
    socket.onAudioReconnectError(handlers.audioReconnectError);
    socket.onLearnerTranscription(handlers.learnerTranscription);
    socket.onAudioOutputAlignment(handlers.audioOutputAlignment);
    socket.onAudioOutputChunk(handlers.audioOutputChunk);
    socket.onAudioOutputInterrupted(handlers.audioOutputInterrupted);
    socket.onAudioOutputError(handlers.audioOutputError);
    socket.onAudioOutputComplete(handlers.audioOutputComplete);
    socket.onAudioStarted(handlers.audioStarted);
  }

  private createVoiceMentorSocketHandlers(
    session: ExternalAudioSession,
  ): VoiceMentorSocketHandlers {
    return {
      connect: () => {
        if (
          session.sessionRunId &&
          session.recoveryState === EXTERNAL_AUDIO_RECOVERY_STATE.RECOVERING
        ) {
          this.requestRecovery(session);
        }
      },
      disconnect: () => {
        if (session.sessionRunId) {
          this.beginRecovery(session);
        }
      },
      audioStarted: (payload) => {
        session.sessionRunId = payload.sessionRunId;
        session.recoveryAttempt = 0;
        session.recoveryState = EXTERNAL_AUDIO_RECOVERY_STATE.CONNECTED;
        this.acknowledgeChunks(session, payload.nextAudioSeq);
        this.realtimePublisher.emitToRoom(
          VOICE_SOCKET_EVENT.AUDIO_STARTED,
          session.sessionId,
          payload,
        );
      },
      audioChunked: (payload) => {
        if (payload.sessionRunId !== session.sessionRunId) {
          return;
        }

        this.acknowledgeChunks(session, payload.nextAudioSeq);
        this.realtimePublisher.emitToRoom(
          VOICE_SOCKET_EVENT.AUDIO_CHUNK_ACCEPTED,
          session.sessionId,
          payload,
        );
      },
      audioChunkError: (payload) => {
        this.realtimePublisher.emitToRoom(
          VOICE_SOCKET_EVENT.AUDIO_CHUNK_ERROR,
          session.sessionId,
          payload,
        );
        this.beginRecovery(session);
        this.requestRecovery(session);
      },
      audioRecovered: (payload) => {
        this.handleRecovered(session, payload);
      },
      audioReconnectError: (payload) => {
        this.handleReconnectError(session, payload);
      },
      learnerTranscription: async (payload) => {
        if (this.sessionStore.get(session.sessionId) !== session) return;
        await this.handleLearnerTranscription(session.sessionId, payload);
      },
      audioOutputAlignment: (payload) => {
        const nextPayload: AudioOutputAlignmentEventPayload = {
          turnId: payload.jobId,
          sequence: payload.data.sequence,
          words: payload.data.words,
        };
        this.realtimePublisher.emitToRoom(
          VOICE_SOCKET_EVENT.AUDIO_OUTPUT_ALIGNMENT,
          session.sessionId,
          nextPayload,
        );
      },
      audioOutputChunk: (payload) => {
        if (session.pendingTtsTrigger) {
          session.activeTurnId = payload.jobId;
          session.pendingTtsTrigger = false;
        }
        if (!session.activeTurnId || payload.jobId !== session.activeTurnId) {
          return;
        }

        const nextPayload = {
          seq: payload.data.seq,
          codec: payload.data.codec,
          chunkBase64: payload.data.chunkBase64,
          sampleRate: payload.data.sampleRate,
          turnId: payload.jobId,
        };
        this.realtimePublisher.emitToRoom(
          VOICE_SOCKET_EVENT.AUDIO_SPEECH,
          session.sessionId,
          nextPayload,
        );
      },
      audioOutputInterrupted: (payload) => {
        const reportedTurnId = payload.data.interruptedTurnId;
        const activeStreamTurnId = session.activeMentorStream?.turnId ?? null;
        const interruptedTurnId = reportedTurnId === null ? activeStreamTurnId : reportedTurnId;
        const nextPayload = {
          turnId: interruptedTurnId ?? undefined,
        };
        this.realtimePublisher.emitToRoom(
          VOICE_SOCKET_EVENT.AUDIO_INTERRUPTED,
          session.sessionId,
          nextPayload,
        );
        const interruptedCurrentTurn =
          interruptedTurnId !== null &&
          (session.activeTurnId === interruptedTurnId || activeStreamTurnId === interruptedTurnId);
        if (interruptedCurrentTurn) {
          session.pendingInterruption = true;
        }
        if (interruptedTurnId && activeStreamTurnId === interruptedTurnId) {
          session.interruptedTurnIds.add(interruptedTurnId);
          session.activeMentorStream?.abortController.abort("MENTOR_RESPONSE_INTERRUPTED");
        }
        if (interruptedTurnId) {
          session.audioOutputErrors.delete(interruptedTurnId);
        }
        if (session.activeTurnId === interruptedTurnId) {
          session.activeTurnId = null;
        }
      },
      audioOutputError: (payload) => {
        if (!session.activeTurnId || payload.jobId !== session.activeTurnId) {
          return;
        }

        session.audioOutputErrors.set(payload.jobId, payload.data);
        if (session.activeMentorStream?.turnId === payload.jobId) {
          session.activeMentorStream.abortController.abort("TTS_STREAM_ERROR");
        }
        this.logger.warn(
          `Luma audio output failed for mentor turn ${payload.jobId} in session ${session.sessionId}: ${payload.data.code}`,
        );
      },
      audioOutputComplete: (payload) => {
        const completedTurnId =
          session.activeTurnId && payload.jobId === session.activeTurnId
            ? session.activeTurnId
            : null;
        const nextPayload = {
          turnId: completedTurnId ?? undefined,
        };
        this.realtimePublisher.emitToRoom(
          VOICE_SOCKET_EVENT.AUDIO_OUTPUT_COMPLETED,
          session.sessionId,
          nextPayload,
        );
        if (completedTurnId) {
          session.audioOutputErrors.delete(completedTurnId);
        }
        if (session.activeTurnId === completedTurnId) {
          session.activeTurnId = null;
        }
      },
    };
  }

  private sendChunkOperation(
    session: ExternalAudioSession,
    operation: ExternalAudioChunkOperation,
  ): void {
    session.socket.sendAudioChunk(operation.payload, operation.bytes);
    session.lastSentAudioSeq = Math.max(session.lastSentAudioSeq, operation.payload.meta.seq);
  }

  private sendOrDeferBoundary(
    session: ExternalAudioSession,
    operation: ExternalAudioSpeechBoundaryOperation,
  ): void {
    if (
      session.recoveryState === EXTERNAL_AUDIO_RECOVERY_STATE.RECOVERING ||
      !session.socket.connected
    ) {
      session.deferredOperations.push(operation);
      this.beginRecovery(session);
      return;
    }

    this.sendBoundaryOperation(session, operation);
  }

  private sendBoundaryOperation(
    session: ExternalAudioSession,
    operation: ExternalAudioSpeechBoundaryOperation,
  ): void {
    if (operation.type === EXTERNAL_AUDIO_OPERATION.SPEECH_START) {
      session.socket.sendClientSpeechStart(operation.payload);
      return;
    }

    session.socket.sendClientSpeechEnd(operation.payload);
  }

  private beginRecovery(session: ExternalAudioSession): void {
    if (session.recoveryState === EXTERNAL_AUDIO_RECOVERY_STATE.RECOVERING) {
      return;
    }

    session.recoveryState = EXTERNAL_AUDIO_RECOVERY_STATE.RECOVERING;
    this.realtimePublisher.emitToRoom(
      VOICE_SOCKET_EVENT.AUDIO_RECOVERY_STARTED,
      session.sessionId,
      { attempt: session.recoveryAttempt + 1 },
    );
    session.recoveryTimeout = setTimeout(() => {
      this.failRecovery(session, "AUDIO_RECOVERY_TIMEOUT");
    }, EXTERNAL_AUDIO_RECOVERY_TIMEOUT_MS);
  }

  private requestRecovery(session: ExternalAudioSession): void {
    if (
      !session.sessionRunId ||
      !session.socket.connected ||
      session.recoveryRequestPending ||
      session.recoveryState !== EXTERNAL_AUDIO_RECOVERY_STATE.RECOVERING
    ) {
      return;
    }

    if (session.recoveryAttempt >= EXTERNAL_AUDIO_MAX_RECOVERY_ATTEMPTS) {
      this.failRecovery(session, "AUDIO_RECOVERY_ATTEMPTS_EXHAUSTED");
      return;
    }

    session.recoveryAttempt += 1;
    session.recoveryRequestPending = true;
    session.socket.reconnectAudio({
      type: LUMA_SOCKET_MESSAGE_TYPES.AUDIO_RECONNECT,
      sessionRunId: session.sessionRunId,
      lastSentAudioSeq: Math.max(0, session.lastSentAudioSeq),
      attempt: session.recoveryAttempt,
    });
  }

  private handleRecovered(session: ExternalAudioSession, payload: AudioRecoveryPayload): void {
    if (payload.sessionRunId !== session.sessionRunId) {
      this.failRecovery(session, "AUDIO_SESSION_RUN_MISMATCH");
      return;
    }

    session.recoveryRequestPending = false;
    this.clearRecoveryAttemptTimers(session);
    this.acknowledgeChunks(session, payload.nextAudioSeq);

    const deferredChunkSequences = new Set(
      session.deferredOperations.flatMap((operation) =>
        operation.type === EXTERNAL_AUDIO_OPERATION.CHUNK ? [operation.payload.meta.seq] : [],
      ),
    );
    const replayOperations = [...session.unacknowledgedChunks.values()]
      .filter(
        (operation) =>
          operation.payload.meta.seq >= payload.nextAudioSeq &&
          !deferredChunkSequences.has(operation.payload.meta.seq),
      )
      .sort((left, right) => left.payload.meta.seq - right.payload.meta.seq);
    const firstReplaySequence = replayOperations[0]?.payload.meta.seq;
    if (
      payload.nextAudioSeq <= session.lastSentAudioSeq &&
      firstReplaySequence !== payload.nextAudioSeq
    ) {
      this.failRecovery(session, "AUDIO_SEQUENCE_RECOVERY_BUFFER_MISS");
      return;
    }

    for (const operation of replayOperations) {
      this.sendChunkOperation(session, operation);
    }

    const deferredOperations = session.deferredOperations.splice(0);
    for (const operation of deferredOperations) {
      if (
        operation.type === EXTERNAL_AUDIO_OPERATION.CHUNK &&
        operation.payload.meta.seq < payload.nextAudioSeq
      ) {
        continue;
      }

      if (operation.type === EXTERNAL_AUDIO_OPERATION.CHUNK) {
        this.sendChunkOperation(session, operation);
        continue;
      }

      this.sendBoundaryOperation(session, operation);
    }

    session.recoveryState = EXTERNAL_AUDIO_RECOVERY_STATE.CONNECTED;
    session.recoveryAttempt = 0;
    this.realtimePublisher.emitToRoom(
      VOICE_SOCKET_EVENT.AUDIO_RECOVERED,
      session.sessionId,
      payload,
    );
  }

  private handleReconnectError(
    session: ExternalAudioSession,
    payload: AudioProtocolErrorPayload,
  ): void {
    session.recoveryRequestPending = false;
    const isTerminal = EXTERNAL_AUDIO_TERMINAL_RECOVERY_ERROR_CODES.some(
      (code) => code === payload.code,
    );
    if (isTerminal || session.recoveryAttempt >= EXTERNAL_AUDIO_MAX_RECOVERY_ATTEMPTS) {
      this.failRecovery(session, payload.code);
      return;
    }

    if (session.recoveryRetryTimeout) {
      clearTimeout(session.recoveryRetryTimeout);
    }
    const retryDelayMs = Math.min(250 * session.recoveryAttempt, 2_000);
    session.recoveryRetryTimeout = setTimeout(() => {
      session.recoveryRetryTimeout = null;
      this.requestRecovery(session);
    }, retryDelayMs);
  }

  private acknowledgeChunks(session: ExternalAudioSession, nextAudioSeq: number): void {
    for (const sequence of session.unacknowledgedChunks.keys()) {
      if (sequence < nextAudioSeq) {
        session.unacknowledgedChunks.delete(sequence);
      }
    }
  }

  private failRecovery(session: ExternalAudioSession, code: string): void {
    if (session.recoveryState === EXTERNAL_AUDIO_RECOVERY_STATE.FAILED) {
      return;
    }

    session.recoveryState = EXTERNAL_AUDIO_RECOVERY_STATE.FAILED;
    this.clearRecoveryTimers(session);
    this.logger.warn(`Luma audio recovery failed for session ${session.sessionId}: ${code}`);
    this.realtimePublisher.emitToRoom(VOICE_SOCKET_EVENT.AUDIO_RECONNECT_ERROR, session.sessionId, {
      type: LUMA_SOCKET_MESSAGE_TYPES.AUDIO_RECONNECT,
      sessionId: session.sessionId,
      sessionRunId: session.sessionRunId ?? undefined,
      attempt: session.recoveryAttempt,
      code,
    });
    this.clearSession(session.sessionId);
  }

  private clearRecoveryAttemptTimers(session: ExternalAudioSession): void {
    if (session.recoveryTimeout) {
      clearTimeout(session.recoveryTimeout);
      session.recoveryTimeout = null;
    }
    if (session.recoveryRetryTimeout) {
      clearTimeout(session.recoveryRetryTimeout);
      session.recoveryRetryTimeout = null;
    }
  }

  private clearRecoveryTimers(session: ExternalAudioSession): void {
    this.clearRecoveryAttemptTimers(session);
    if (session.clientDisconnectTimeout) {
      clearTimeout(session.clientDisconnectTimeout);
      session.clientDisconnectTimeout = null;
    }
  }

  /** Commit each accepted learner prefix once and stream a character response on its job. */
  private async handleLearnerTranscription(
    sessionId: string,
    payload: LearnerTranscriptionPayload,
  ): Promise<void> {
    const session = this.sessionStore.get(sessionId);
    if (!session) {
      return;
    }

    const text = payload.data.text?.trim();
    if (!text) {
      return;
    }

    const proactive = session.proactive;
    const isPartial = payload.data.status === LEARNER_TRANSCRIPT_STATUSES.PARTIAL;
    const rawCut = "proactiveCut" in payload.data ? payload.data.proactiveCut : undefined;
    const cut = parseProactiveCut(rawCut);
    if (proactive?.completedJobs.has(payload.jobId)) return;
    if (proactive?.consumedLearnerTurns.has(payload.data.turnId)) return;
    if (rawCut != null) {
      if (
        !cut ||
        !proactive ||
        isPartial ||
        payload.data.status !== LEARNER_TRANSCRIPT_STATUSES.FINAL ||
        payload.data.turnId !== payload.jobId ||
        cut.sessionRunId !== session.sessionRunId ||
        proactive.consumedLearnerTurns.has(cut.learnerTurnId)
      )
        return;
      if (
        proactive.currentPartial?.learnerTurnId !== cut.learnerTurnId ||
        proactive.currentPartial.text !== text
      ) {
        session.socket.sendMentorTextError({
          type: "mentor.text.error",
          jobId: payload.jobId,
          code: "PROACTIVE_PREFIX_MISMATCH",
          message: "No matching live learner prefix",
          retryable: false,
        });
        return;
      }
    }
    if (proactive && isPartial) {
      proactive.currentPartial = { learnerTurnId: payload.data.turnId, text };
    } else if (proactive) {
      proactive.completedJobs.add(payload.jobId);
      if (proactive.currentPartial) {
        proactive.consumedLearnerTurns.add(proactive.currentPartial.learnerTurnId);
      }
      proactive.currentPartial = null;
    }

    this.emitLearnerTranscription(sessionId, {
      text,
      jobId: payload.jobId,
      turnId: payload.data.turnId,
      segmentId: payload.data.segmentId,
      revision: payload.data.revision,
      status: payload.data.status,
      ...(cut
        ? { floorTransfer: { sessionRunId: cut.sessionRunId, boundarySeq: cut.boundarySeq } }
        : {}),
    });

    if (isPartial) {
      return;
    }

    const voiceDeliveryContext = this.resolveVoiceDeliveryContext(payload.data.timing);

    session.activeTurnId = payload.jobId ?? null;
    session.pendingTtsTrigger = false;
    const voiceTurnWasInterrupted = !cut && session.pendingInterruption;
    session.pendingInterruption = false;
    const abortController = new AbortController();
    session.activeMentorStream = {
      turnId: payload.jobId,
      abortController,
    };

    let shouldForwardMentorText = true;
    let stoppedByAudioOutputError = false;
    try {
      await this.tenantDbRunner.runWithTenant(session.currentUser.tenantId, async () => {
        await this.assertPreviewTurnAccess(session);
        const stream = await this.aiService.streamMessage(
          {
            threadId: session.threadId,
            content: text,
            lessonId: session.lessonId,
            voiceSessionId: sessionId,
            voiceTurnId: payload.jobId,
            voiceTurnWasInterrupted,
            ...(cut ? { voiceProactiveCut: { action: cut.action, scope: cut.scope } } : {}),
            voiceDeliveryContext,
            abortSignal: abortController.signal,
          },
          OPENAI_MODELS.VOICE,
          session.currentUser,
          true,
        );
        if (this.sessionStore.get(session.sessionId) !== session) return;
        shouldForwardMentorText = stream.source === AI_RUNTIME_SOURCES.CORE;

        let responseText = "";
        let pendingDeltaChunk = "";
        const displayParser = new VoiceMarkupDisplayParser();
        let seq = 1;
        for await (const delta of stream.textStream) {
          if (this.sessionStore.get(session.sessionId) !== session) return;
          if (shouldForwardMentorText && session.audioOutputErrors.has(payload.jobId)) {
            stoppedByAudioOutputError = true;
            break;
          }
          if (!delta) continue;

          responseText += delta;
          pendingDeltaChunk += delta;
          this.emitMentorResponseDelta(sessionId, {
            text: displayParser.push(delta),
            jobId: payload.jobId,
          });

          if (!this.shouldFlushMentorDeltaChunk(pendingDeltaChunk)) {
            continue;
          }

          if (shouldForwardMentorText) {
            seq = this.sendMentorTextDeltaChunk(session, payload.jobId, pendingDeltaChunk, seq);
          }
          pendingDeltaChunk = "";
        }

        if (this.sessionStore.get(session.sessionId) !== session) return;
        const wasInterrupted = session.interruptedTurnIds.delete(payload.jobId);
        if (wasInterrupted) {
          session.audioOutputErrors.delete(payload.jobId);
          this.emitMentorResponseCompleted(sessionId, {
            text: "",
            jobId: payload.jobId,
            reason: "error",
          });
          if (session.activeTurnId === payload.jobId) {
            session.activeTurnId = null;
          }
          return;
        }

        const audioOutputError = session.audioOutputErrors.get(payload.jobId);
        if (shouldForwardMentorText && (stoppedByAudioOutputError || audioOutputError)) {
          session.audioOutputErrors.delete(payload.jobId);
          session.socket.sendMentorTextError({
            type: "mentor.text.error",
            jobId: payload.jobId,
            code: audioOutputError?.code ?? "AUDIO_OUTPUT_ERROR",
            message: audioOutputError?.message ?? "Mentor audio output failed",
            retryable: audioOutputError?.retryable ?? false,
          });
          this.emitMentorResponseCompleted(sessionId, {
            text: "",
            jobId: payload.jobId,
            reason: "error",
          });
          if (session.activeTurnId === payload.jobId) {
            session.activeTurnId = null;
          }
          return;
        }

        if (shouldForwardMentorText && pendingDeltaChunk.length > 0) {
          seq = this.sendMentorTextDeltaChunk(session, payload.jobId, pendingDeltaChunk, seq);
        }
        this.emitMentorResponseDelta(sessionId, {
          text: displayParser.finish(),
          jobId: payload.jobId,
        });

        if (shouldForwardMentorText) {
          session.socket.sendMentorTextEnd({
            type: "mentor.text.end",
            jobId: payload.jobId,
            reason: "complete",
          });
        }

        this.emitMentorResponseCompleted(sessionId, {
          text: stripVoiceControlTags(responseText),
          jobId: payload.jobId,
          reason: "complete",
        });
      });
    } catch (error) {
      abortController.abort();
      if (this.sessionStore.get(session.sessionId) !== session) return;
      this.logger.error("Failed to stream mentor response", error);

      const wasInterrupted = session.interruptedTurnIds.delete(payload.jobId);
      if (wasInterrupted) {
        session.audioOutputErrors.delete(payload.jobId);
        this.emitMentorResponseCompleted(sessionId, {
          text: "",
          jobId: payload.jobId,
          reason: "error",
        });
        if (session.activeTurnId === payload.jobId) {
          session.activeTurnId = null;
        }
        return;
      }

      const audioOutputError = session.audioOutputErrors.get(payload.jobId);
      if (shouldForwardMentorText && audioOutputError) {
        session.audioOutputErrors.delete(payload.jobId);
        session.socket.sendMentorTextError({
          type: "mentor.text.error",
          jobId: payload.jobId,
          code: audioOutputError.code,
          message: audioOutputError.message,
          retryable: audioOutputError.retryable,
        });
        this.emitMentorResponseCompleted(sessionId, {
          text: "",
          jobId: payload.jobId,
          reason: "error",
        });
        if (session.activeTurnId === payload.jobId) {
          session.activeTurnId = null;
        }
        return;
      }

      if (shouldForwardMentorText) {
        session.socket.sendMentorTextError({
          type: "mentor.text.error",
          jobId: payload.jobId,
          code: "MENTOR_RESPONSE_FAILED",
          message: "Mentor response failed",
          retryable: false,
        });
      }
      this.emitMentorResponseCompleted(sessionId, {
        text: "",
        jobId: payload.jobId,
        reason: "error",
      });
      if (session.activeTurnId === payload.jobId) session.activeTurnId = null;
    } finally {
      if (session.activeMentorStream?.turnId === payload.jobId) {
        session.activeMentorStream = null;
      }
    }
  }

  private resolveVoiceDeliveryContext(
    timing: LearnerTranscriptionPayload["data"]["timing"],
  ): AiVoiceDeliveryContext | undefined {
    if (!timing) {
      return undefined;
    }

    const requiredValues = [
      timing.elapsedMs,
      timing.speechMs,
      timing.pauseCount,
      timing.longestPauseMs,
      timing.segmentCount,
      timing.wordCount,
    ];
    if (requiredValues.some((value) => this.toNonNegativeInteger(value) === undefined)) {
      return undefined;
    }

    const timingPrecision = timing.timingPrecision?.trim();
    if (!timingPrecision) {
      return undefined;
    }

    return {
      elapsedMs: this.toNonNegativeInteger(timing.elapsedMs) as number,
      speechMs: this.toNonNegativeInteger(timing.speechMs) as number,
      pauseCount: this.toNonNegativeInteger(timing.pauseCount) as number,
      longestPauseMs: this.toNonNegativeInteger(timing.longestPauseMs) as number,
      averagePauseMs: this.toOptionalNonNegativeInteger(timing.averagePauseMs),
      segmentCount: this.toNonNegativeInteger(timing.segmentCount) as number,
      wordCount: this.toNonNegativeInteger(timing.wordCount) as number,
      wordsPerMinute: this.toOptionalNonNegativeInteger(timing.wordsPerMinute),
      timingPrecision,
    };
  }

  private toNonNegativeInteger(value: unknown): number | undefined {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return undefined;
    }

    return Math.max(0, Math.trunc(value));
  }

  private toOptionalNonNegativeInteger(value: unknown): number | null {
    if (value === null || value === undefined) {
      return null;
    }

    return this.toNonNegativeInteger(value) ?? null;
  }

  private shouldFlushMentorDeltaChunk(chunk: string): boolean {
    if (chunk.length >= ExternalAudioService.MENTOR_DELTA_FLUSH_MAX_CHARS) {
      return true;
    }

    // Incremental JSON text can end inside a word. Forward earlier word boundaries;
    // Luma's speech parser retains unfinished words and pronunciation controls.
    return /[.!?]\s*$/.test(chunk) || /\s/.test(chunk);
  }

  private sendMentorTextDeltaChunk(
    session: ExternalAudioSession,
    jobId: string,
    text: string,
    seq: number,
  ): number {
    session.socket.sendMentorTextDelta({
      type: "mentor.text.delta",
      seq,
      text,
      jobId,
    });

    return seq + 1;
  }

  private emitLearnerTranscription(
    sessionId: string,
    payload: LearnerTranscriptionEventPayload,
  ): void {
    this.realtimePublisher.emitToRoom(VOICE_SOCKET_EVENT.LEARNER_TRANSCRIPTION, sessionId, payload);
  }

  private emitMentorResponseDelta(
    sessionId: string,
    payload: MentorResponseDeltaEventPayload,
  ): void {
    if (!payload.text) {
      return;
    }

    this.realtimePublisher.emitToRoom(VOICE_SOCKET_EVENT.MENTOR_RESPONSE_DELTA, sessionId, payload);
  }

  private emitMentorResponseCompleted(
    sessionId: string,
    payload: MentorResponseCompletedEventPayload,
  ): void {
    this.realtimePublisher.emitToRoom(
      VOICE_SOCKET_EVENT.MENTOR_RESPONSE_COMPLETED,
      sessionId,
      payload,
    );
  }

  private async canStartLessonVoice(
    lessonId: UUIDType,
    preview: boolean | undefined,
    currentUser: WsUser,
  ): Promise<boolean> {
    if (preview) return canPreviewAiMentorLesson(this.aiRepository, lessonId, currentUser);
    return this.canAccessLesson(lessonId, currentUser);
  }

  private async assertPreviewTurnAccess(session: ExternalAudioSession): Promise<void> {
    if (!session.preview) return;
    const canPreview =
      session.lessonId &&
      (await canPreviewAiMentorLesson(this.aiRepository, session.lessonId, session.currentUser));
    if (!canPreview) throw new Error("common.toast.noAccess");
  }

  private async canAccessLesson(lessonId: UUIDType, currentUser: WsUser): Promise<boolean> {
    if (
      hasAnyPermission(currentUser.permissions, [
        PERMISSIONS.COURSE_UPDATE,
        PERMISSIONS.COURSE_UPDATE_OWN,
      ])
    ) {
      return true;
    }

    const [lessonAccess] = await this.aiRepository.checkLessonAssignment(
      lessonId,
      currentUser.userId,
    );

    if (!lessonAccess) {
      return false;
    }

    return Boolean(lessonAccess.isAssigned || lessonAccess.isFreemium);
  }

  private buildStartAudioPayload(
    payload: StartAudioBody,
    language: SupportedLanguages,
    voiceStartConfig: VoiceMentorStartConfig,
  ): StartAudioPayload {
    return {
      type: LUMA_SOCKET_MESSAGE_TYPES.AUDIO_START,
      audioAction: LUMA_AUDIO_ACTIONS.VOICE_MENTOR,
      language,
      ...(voiceStartConfig.preset ? { preset: voiceStartConfig.preset } : {}),
      ...(voiceStartConfig.customTtsReference
        ? { customTtsReference: voiceStartConfig.customTtsReference }
        : {}),
      meta: {
        sr: payload.meta.sr,
        channels: payload.meta.channels,
        format: LUMA_AUDIO_FORMATS.PCM_S16LE,
      },
      transcriptionMode: TRANSCRIPTION_MODES.REALTIME_STREAM,
    };
  }

  private resolveVoiceStartConfig(
    voiceConfig?: VoiceMentorSessionContext["voiceConfig"],
  ): VoiceMentorStartConfig {
    const customTtsReference = voiceConfig?.customTtsReference?.trim() || null;
    const ttsPreset =
      voiceConfig?.ttsPreset === AI_MENTOR_TTS_PRESET.FEMALE
        ? AI_MENTOR_TTS_PRESET.FEMALE
        : AI_MENTOR_TTS_PRESET.MALE;

    if (voiceConfig?.voiceMode === AI_MENTOR_VOICE_MODE.CUSTOM && customTtsReference) {
      return { customTtsReference };
    }

    return { preset: ttsPreset };
  }

  private buildStopAudioPayload(): AudioStopPayload {
    return {
      type: LUMA_SOCKET_MESSAGE_TYPES.AUDIO_STOP,
    };
  }
}
