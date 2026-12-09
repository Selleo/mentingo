import { createServer } from "node:http";

import {
  LUMA_CAPTURE_PROFILES,
  LUMA_SOCKET_LISTEN_EVENTS,
  LUMA_SOCKET_MESSAGE_TYPES,
  TRANSCRIPTION_MODES,
} from "@mentingo/luma-sdk";
import { Server } from "socket.io";

import { waitForValue } from "./voice-sockets";

import type { AudioRecoveryPayload, AudioStartedPayload } from "@mentingo/luma-sdk";
import type { Socket } from "socket.io";

const FAKE_LUMA_API_KEY = "test-luma-voice-key";

export type FakeLumaVoiceMessage = { event: string; args: unknown[] };

export type FakeLumaVoiceConnection = {
  sessionId: string;
  apiKey: unknown;
  currentSocketUser: unknown;
  messages: FakeLumaVoiceMessage[];
  socket: Socket;
};

export type FakeLumaVoice = Awaited<ReturnType<typeof startFakeLumaVoice>>;

const TRANSCRIPTION_SESSION_PLAN = {
  effectiveTranscriptionMode: TRANSCRIPTION_MODES.REALTIME_STREAM,
  captureProfile: LUMA_CAPTURE_PROFILES.VAD_SEGMENTED,
  endpointOwner: "provider",
  interruptionMarker: "speech_start",
  supportsSpeechEvents: true,
  providerAdapter: "fake",
  boundarySource: "client",
  supportsPartialTranscripts: true,
  supportsWordTimestamps: true,
  supportsSessionRecovery: true,
} as const;

const readHandshakeAuth = (socket: Socket) => {
  const auth: Record<string, unknown> = socket.handshake.auth;

  return {
    apiKey: auth.apiKey,
    sessionId: typeof auth.sessionId === "string" ? auth.sessionId : "",
    currentSocketUser: auth.currentSocketUser,
  };
};

/**
 * Serves Luma's realtime voice socket on a local port. Every socket the API opens is recorded
 * with its handshake and the events it sent; tests answer as Luma through `sendToSession`.
 * Plain HTTP requests (such as the public configuration lookup) get a 404, so the API keeps its
 * Core runtime.
 */
export async function startFakeLumaVoice() {
  const connections: FakeLumaVoiceConnection[] = [];

  const httpServer = createServer((_incoming, outgoing) => {
    outgoing.writeHead(404, { "content-type": "application/json" });
    outgoing.end(JSON.stringify({ error: "not_found" }));
  });
  const ioServer = new Server(httpServer, { path: "/api/ws/socket.io" });

  ioServer.on("connection", (socket) => {
    const { apiKey, sessionId, currentSocketUser } = readHandshakeAuth(socket);
    const connection: FakeLumaVoiceConnection = {
      sessionId,
      apiKey,
      currentSocketUser,
      messages: [],
      socket,
    };
    connections.push(connection);

    socket.onAny((event: string, ...args: unknown[]) => connection.messages.push({ event, args }));
  });

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const address = httpServer.address();
  if (!address || typeof address === "string") throw new Error("Fake Luma voice has no address");
  const { port } = address;

  const findConnection = (sessionId: string) =>
    connections.filter((connection) => connection.sessionId === sessionId).at(-1);

  const waitForConnection = (sessionId: string) =>
    waitForValue(() => findConnection(sessionId), `Luma voice socket for ${sessionId}`);

  const messagesOf = (sessionId: string, event: string) =>
    (findConnection(sessionId)?.messages ?? []).filter((message) => message.event === event);

  return {
    baseURL: `http://127.0.0.1:${port}`,
    apiKey: FAKE_LUMA_API_KEY,
    connections,

    findConnection,
    waitForConnection,
    messagesOf,

    waitForMessage(sessionId: string, event: string, count = 1) {
      return waitForValue(() => {
        const messages = messagesOf(sessionId, event);

        return messages.length >= count ? messages[count - 1] : undefined;
      }, `Luma voice event ${event} #${count} for ${sessionId}`);
    },

    waitForDisconnect(sessionId: string) {
      return waitForValue(
        () => (findConnection(sessionId)?.socket.connected === false ? true : undefined),
        `Luma voice socket ${sessionId} to close`,
      );
    },

    async sendToSession(sessionId: string, event: string, payload: unknown) {
      const connection = await waitForConnection(sessionId);
      connection.socket.emit(event, payload);
    },

    /** Answers the session's audio start the way Luma does once its transcription provider is ready. */
    async confirmAudioStarted(sessionId: string, sessionRunId: string) {
      const connection = await waitForConnection(sessionId);
      const payload: AudioStartedPayload = {
        type: LUMA_SOCKET_MESSAGE_TYPES.AUDIO_START,
        sessionId,
        sessionRunId,
        audioAction: "VOICE_MENTOR",
        meta: { sr: 16_000, channels: 1, format: "pcm_s16le" },
        currentSocketUser: { userId: "", lessonId: "" },
        transcriptionSessionPlan: TRANSCRIPTION_SESSION_PLAN,
        lastAcceptedAudioSeq: 0,
        nextAudioSeq: 1,
      };
      connection.socket.emit(LUMA_SOCKET_LISTEN_EVENTS.AUDIO_STARTED, payload);

      return payload;
    },

    /** Confirms a recovery request for the session's run, accepting audio from `nextAudioSeq`. */
    async confirmRecovery(sessionId: string, sessionRunId: string, nextAudioSeq: number) {
      const connection = await waitForConnection(sessionId);
      const payload: AudioRecoveryPayload = {
        type: LUMA_SOCKET_MESSAGE_TYPES.AUDIO_RECOVERED,
        sessionId,
        sessionRunId,
        state: "listening",
        providerState: "connected",
        lastAcceptedAudioSeq: nextAudioSeq - 1,
        nextAudioSeq,
        clientLastSentAudioSeq: nextAudioSeq - 1,
        attempt: 1,
        transcriptionSessionPlan: TRANSCRIPTION_SESSION_PLAN,
      };
      connection.socket.emit(LUMA_SOCKET_LISTEN_EVENTS.AUDIO_RECOVERED, payload);

      return payload;
    },

    reset() {
      for (const connection of connections) connection.socket.disconnect(true);
      connections.length = 0;
    },

    async close() {
      ioServer.disconnectSockets(true);
      await new Promise<void>((resolve) => ioServer.close(() => resolve()));
    },
  };
}
