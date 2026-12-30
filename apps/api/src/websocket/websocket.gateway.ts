import { Logger, UseGuards } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { LESSON_EDITING_SOCKET_EVENTS } from "@repo/shared";
import { Server } from "socket.io";

import { WsJwtGuard } from "src/websocket/guards/ws-jwt.guard";
import { getSessionRoomName, getUserRoomName } from "src/websocket/websocket.rooms";
import {
  AuthenticatedSocket,
  HeartbeatPayload,
  JoinLiveTrainingPayload,
  JoinLessonPayload,
  LeaveLiveTrainingPayload,
  LeaveLessonPayload,
} from "src/websocket/websocket.types";

import type { OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit } from "@nestjs/websockets";
import type { Socket } from "socket.io";
import type { WatchLessonEditingHandler } from "src/websocket/websocket.types";

@WebSocketGateway({
  namespace: "/ws",
  path: "/api/ws",
  transports: ["websocket", "polling"],
})
export class WsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(WsGateway.name);

  constructor(private readonly wsJwtGuard: WsJwtGuard) {}

  private heartbeatHandlers: Array<
    (socket: AuthenticatedSocket, payload: HeartbeatPayload) => Promise<void>
  > = [];

  private joinLessonHandlers: Array<
    (socket: AuthenticatedSocket, payload: JoinLessonPayload) => Promise<void>
  > = [];

  private leaveLessonHandlers: Array<
    (socket: AuthenticatedSocket, payload: LeaveLessonPayload) => Promise<void>
  > = [];

  private disconnectHandlers: Array<(socket: AuthenticatedSocket) => Promise<void>> = [];

  afterInit() {
    this.logger.log("WebSocket Gateway initialized");
  }

  /** Rejects handshakes without an active session and joins valid sockets to their user and session rooms. */
  async handleConnection(client: Socket) {
    this.logger.debug(`Client attempting connection: ${client.id}`);

    try {
      await this.wsJwtGuard.authenticateCurrent(client as AuthenticatedSocket);
    } catch {
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket) {
    const authenticatedClient = client as AuthenticatedSocket;
    const user = authenticatedClient.data?.user;

    if (user) {
      this.logger.debug(`Client disconnected: ${client.id}, userId: ${user.userId}`);

      for (const handler of this.disconnectHandlers) {
        try {
          await handler(authenticatedClient);
        } catch (error) {
          this.logger.error(`Disconnect handler error: ${error}`);
        }
      }
    }
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage("join:live-training")
  async handleJoinLiveTraining(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: JoinLiveTrainingPayload,
  ) {
    const { liveTrainingId } = payload;
    const userId = client.data.user.userId;

    const roomName = getLiveTrainingRoomName(liveTrainingId);
    await client.join(roomName);

    this.logger.debug(`User ${userId} joined live training room: ${roomName}`);

    return { success: true, room: roomName };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage("leave:live-training")
  async handleLeaveLiveTraining(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: LeaveLiveTrainingPayload,
  ) {
    const { liveTrainingId } = payload;
    const userId = client.data.user.userId;

    const roomName = getLiveTrainingRoomName(liveTrainingId);
    await client.leave(roomName);

    this.logger.debug(`User ${userId} left live training room: ${roomName}`);

    return { success: true };
  }

  // Editorial membership requires course ownership/permission checks. A learner
  // joining the ordinary lesson room must never receive editing notifications.
  private watchLessonEditingHandler?: WatchLessonEditingHandler;

  onWatchLessonEditing(handler: WatchLessonEditingHandler) {
    this.watchLessonEditingHandler = handler;
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage(LESSON_EDITING_SOCKET_EVENTS.WATCH)
  async handleWatchLessonEditing(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: unknown,
  ) {
    return this.watchLessonEditingHandler?.(client, payload) ?? { success: false };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage("join:lesson")
  async handleJoinLesson(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: JoinLessonPayload,
  ) {
    const { lessonId } = payload;
    const userId = client.data.user.userId;

    const roomName = `lesson:${lessonId}`;
    await client.join(roomName);

    this.logger.debug(`User ${userId} joined lesson room: ${roomName}`);

    for (const handler of this.joinLessonHandlers) {
      try {
        await handler(client, payload);
      } catch (error) {
        this.logger.error(`Join lesson handler error: ${error}`);
      }
    }

    return { success: true, room: roomName };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage("leave:lesson")
  async handleLeaveLesson(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: LeaveLessonPayload,
  ) {
    const { lessonId } = payload;
    const userId = client.data.user.userId;

    const roomName = `lesson:${lessonId}`;
    await client.leave(roomName);

    this.logger.debug(`User ${userId} left lesson room: ${roomName}`);

    for (const handler of this.leaveLessonHandlers) {
      try {
        await handler(client, payload);
      } catch (error) {
        this.logger.error(`Leave lesson handler error: ${error}`);
      }
    }

    return { success: true };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage("heartbeat")
  async handleHeartbeat(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: HeartbeatPayload,
  ) {
    for (const handler of this.heartbeatHandlers) {
      try {
        await handler(client, payload);
      } catch (error) {
        this.logger.error(`Heartbeat handler error: ${error}`);
      }
    }

    return { success: true };
  }

  onHeartbeat(handler: (socket: AuthenticatedSocket, payload: HeartbeatPayload) => Promise<void>) {
    this.heartbeatHandlers.push(handler);
  }

  onJoinLesson(
    handler: (socket: AuthenticatedSocket, payload: JoinLessonPayload) => Promise<void>,
  ) {
    this.joinLessonHandlers.push(handler);
  }

  onLeaveLesson(
    handler: (socket: AuthenticatedSocket, payload: LeaveLessonPayload) => Promise<void>,
  ) {
    this.leaveLessonHandlers.push(handler);
  }

  onDisconnect(handler: (socket: AuthenticatedSocket) => Promise<void>) {
    this.disconnectHandlers.push(handler);
  }

  emitToRoom(room: string, event: string, data: unknown) {
    this.server.to(room).emit(event, data);
  }

  emitToUser(userId: string, event: string, data: unknown) {
    this.server.to(getUserRoomName(userId)).emit(event, data);
  }

  /** Disconnects through the Redis adapter, so sockets held by other API instances close too. */
  disconnectSession(sessionId: string) {
    this.server.in(getSessionRoomName(sessionId)).disconnectSockets(true);
  }

  disconnectUser(userId: string) {
    this.server.in(getUserRoomName(userId)).disconnectSockets(true);
  }
}

export const getLiveTrainingRoomName = (liveTrainingId: string) =>
  `live-training:${liveTrainingId}`;
