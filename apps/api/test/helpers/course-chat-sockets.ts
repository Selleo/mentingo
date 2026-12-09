import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

import { COURSE_CHAT_SOCKET_EVENTS, getCourseChatRoom } from "@repo/shared";
import { io, type Socket } from "socket.io-client";

import { CourseChatPresenceStore } from "src/course-chat/course-chat-presence.store";
import { WsGateway } from "src/websocket/websocket.gateway";
import { getUserRoomName } from "src/websocket/websocket.rooms";

import type { CourseChatMember } from "./course-chat";
import type { INestApplication } from "@nestjs/common";
import type { UUIDType } from "src/common";

const SOCKET_WAIT_TIMEOUT_MS = 3000;
const SOCKET_POLL_INTERVAL_MS = 10;

export type ReceivedSocketEvent = { event: string; payload: unknown };

export type CourseChatSocket = {
  socket: Socket;
  receivedEvents: ReceivedSocketEvent[];
};

export async function listenOnLoopback(app: INestApplication): Promise<string> {
  await app.listen(0, "127.0.0.1");
  const address: unknown = app.getHttpServer().address();

  if (typeof address !== "object" || address === null || !("port" in address)) {
    throw new Error("The test application is not listening on a loopback port");
  }

  return `http://127.0.0.1:${address.port}`;
}

async function socketIdsInRoom(app: INestApplication, room: string) {
  const sockets = await app.get(WsGateway).server.in(room).fetchSockets();

  return sockets.map(({ id }) => id);
}

async function waitUntil(condition: () => Promise<boolean> | boolean, description: string) {
  const deadline = Date.now() + SOCKET_WAIT_TIMEOUT_MS;

  while (Date.now() < deadline) {
    if (await condition()) return;
    await delay(SOCKET_POLL_INTERVAL_MS);
  }

  throw new Error(`Timed out waiting until ${description}`);
}

/**
 * Opens a real Socket.IO connection with the member's session cookie and waits until the server
 * has authenticated it into the member's personal room, so user-targeted events can reach it.
 */
export async function connectCourseChatSocket(
  app: INestApplication,
  baseUrl: string,
  member: CourseChatMember,
): Promise<CourseChatSocket> {
  const socket = io(`${baseUrl}/ws`, {
    path: "/api/ws",
    transports: ["websocket"],
    reconnection: false,
    forceNew: true,
    extraHeaders: { cookie: member.cookie },
  });
  const receivedEvents: ReceivedSocketEvent[] = [];
  socket.onAny((event: string, payload: unknown) => receivedEvents.push({ event, payload }));

  await new Promise<void>((resolve, reject) => {
    socket.once("connect", () => resolve());
    socket.once("connect_error", reject);
  });
  await waitUntil(
    async () =>
      (await socketIdsInRoom(app, getUserRoomName(member.user.id))).includes(socket.id ?? ""),
    `socket of user ${member.user.id} is authenticated`,
  );

  return { socket, receivedEvents };
}

export async function joinCourseChat(courseChatSocket: CourseChatSocket, courseId: UUIDType) {
  return courseChatSocket.socket
    .timeout(SOCKET_WAIT_TIMEOUT_MS)
    .emitWithAck(COURSE_CHAT_SOCKET_EVENTS.JOIN, { courseId });
}

export async function leaveCourseChat(courseChatSocket: CourseChatSocket, courseId: UUIDType) {
  return courseChatSocket.socket
    .timeout(SOCKET_WAIT_TIMEOUT_MS)
    .emitWithAck(COURSE_CHAT_SOCKET_EVENTS.LEAVE, { courseId });
}

/** Sends a join that the server rejects and returns the message of the exception it emits. */
export async function joinCourseChatExpectingRejection(
  courseChatSocket: CourseChatSocket,
  payload: { courseId?: UUIDType },
): Promise<unknown> {
  const exception = new Promise<unknown>((resolve) =>
    courseChatSocket.socket.once("exception", (error: { message?: unknown }) =>
      resolve(error.message),
    ),
  );
  courseChatSocket.socket.emit(COURSE_CHAT_SOCKET_EVENTS.JOIN, payload);

  return exception;
}

export async function waitForSocketEvent(
  courseChatSocket: CourseChatSocket,
  event: string,
  isExpectedPayload: (payload: unknown) => boolean = () => true,
): Promise<unknown> {
  const findEvent = () =>
    courseChatSocket.receivedEvents.find(
      (received) => received.event === event && isExpectedPayload(received.payload),
    );

  await waitUntil(() => Boolean(findEvent()), `socket receives ${event}`);

  return findEvent()?.payload;
}

/**
 * Completes a request-response round trip on the socket. Events emitted to it earlier arrive
 * first, so afterwards an empty event list proves the socket was never sent them.
 */
export async function flushSocket(courseChatSocket: CourseChatSocket) {
  await leaveCourseChat(courseChatSocket, randomUUID());
}

export function receivedEventsNamed(courseChatSocket: CourseChatSocket, event: string) {
  return courseChatSocket.receivedEvents
    .filter((received) => received.event === event)
    .map(({ payload }) => payload);
}

export async function isSocketInCourseChatRoom(
  app: INestApplication,
  courseChatSocket: CourseChatSocket,
  courseId: UUIDType,
) {
  return (await socketIdsInRoom(app, getCourseChatRoom(courseId))).includes(
    courseChatSocket.socket.id ?? "",
  );
}

/** Disconnects the socket and waits until the server has cleared its course chat presence. */
export async function disconnectCourseChatSocket(
  app: INestApplication,
  courseChatSocket: CourseChatSocket,
) {
  const socketId = courseChatSocket.socket.id ?? "";
  courseChatSocket.socket.disconnect();

  await waitUntil(
    async () =>
      (await app.get(CourseChatPresenceStore).getSocketMemberships(socketId)).length === 0,
    `presence of socket ${socketId} is cleared`,
  );
}
