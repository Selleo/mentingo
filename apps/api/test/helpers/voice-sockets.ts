import { setTimeout as delay } from "node:timers/promises";

import { io } from "socket.io-client";

import type { INestApplication } from "@nestjs/common";
import type { AddressInfo } from "node:net";

const VOICE_SOCKET_WAIT_MS = 10_000;
const VOICE_SOCKET_POLL_MS = 25;
const VOICE_SOCKET_ACK_TIMEOUT_MS = 5_000;

export type ReceivedSocketMessage = { event: string; payload: unknown };

export type VoiceSocket = Awaited<ReturnType<typeof connectVoiceSocket>>;

/** Polls until `findValue` returns something other than `undefined`. */
export async function waitForValue<T>(
  findValue: () => T | undefined,
  description: string,
  timeoutMs = VOICE_SOCKET_WAIT_MS,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const value = findValue();
    if (value !== undefined) return value;

    await delay(VOICE_SOCKET_POLL_MS);
  }

  throw new Error(`Timed out waiting for ${description}`);
}

/** Polls until the asynchronous `check` holds. */
export async function waitUntil(
  check: () => Promise<boolean>,
  description: string,
  timeoutMs = VOICE_SOCKET_WAIT_MS,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await check()) return;

    await delay(VOICE_SOCKET_POLL_MS);
  }

  throw new Error(`Timed out waiting for ${description}`);
}

/** Starts the HTTP server once, so browser sockets can reach the API's `/ws` namespace. */
export async function listenForVoiceSockets(app: INestApplication) {
  await app.listen(0, "127.0.0.1");
  const { port }: AddressInfo = app.getHttpServer().address();

  return `http://127.0.0.1:${port}`;
}

/** Connects a browser-like socket to the API with the given session cookie and records every event it receives. */
export async function connectVoiceSocket(apiOrigin: string, cookie?: string) {
  const socket = io(`${apiOrigin}/ws`, {
    path: "/api/ws",
    transports: ["websocket"],
    reconnection: false,
    forceNew: true,
    extraHeaders: cookie ? { cookie } : {},
  });
  const received: ReceivedSocketMessage[] = [];
  socket.onAny((event: string, payload: unknown) => received.push({ event, payload }));

  const sessionId = await new Promise<string>((resolve, reject) => {
    socket.once("connect", () =>
      socket.id ? resolve(socket.id) : reject(new Error("Voice socket connected without an id")),
    );
    socket.once("connect_error", reject);
  });

  const messagesOf = (event: string) =>
    received.filter((message) => message.event === event).map((message) => message.payload);

  return {
    sessionId,
    received,
    messagesOf,

    send(event: string, payload?: unknown) {
      socket.emit(event, payload);
    },

    sendWithAck(event: string, payload: unknown): Promise<unknown> {
      return socket.timeout(VOICE_SOCKET_ACK_TIMEOUT_MS).emitWithAck(event, payload);
    },

    waitForMessage(event: string, count = 1) {
      return waitForValue(() => {
        const messages = messagesOf(event);

        return messages.length >= count ? messages[count - 1] : undefined;
      }, `voice socket event ${event} #${count}`);
    },

    waitForDisconnect() {
      return waitForValue(
        () => (socket.connected ? undefined : true),
        "voice socket disconnection",
      );
    },

    isConnected: () => socket.connected,

    disconnect() {
      socket.disconnect();
    },
  };
}
