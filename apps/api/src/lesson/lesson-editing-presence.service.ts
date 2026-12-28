import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { LESSON_EDITING_SOCKET_EVENTS } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

import { UUIDSchema } from "src/common";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { WsGateway } from "src/websocket/websocket.gateway";

import { courseEditingRoom, lessonEditingRoom } from "./lesson-editing.rooms";
import { AdminLessonService } from "./services/adminLesson.service";

import type { Socket } from "socket.io";
import type { AuthenticatedSocket } from "src/websocket/websocket.types";

const sequence = Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER });
const watchSchema = Type.Union([
  Type.Object(
    { sequence, lessonId: UUIDSchema, language: supportedLanguagesSchema },
    { additionalProperties: false },
  ),
  Type.Object({ sequence, lessonId: Type.Null() }, { additionalProperties: false }),
]);

type Membership = {
  lessonId: string;
  language: string;
  lessonRoom: string;
  courseRoom: string;
  presenceRoom: string;
};

type Watch = { sequence: number; membership?: Membership };

@Injectable()
export class LessonEditingPresenceService implements OnModuleInit {
  private readonly logger = new Logger(LessonEditingPresenceService.name);
  private readonly watches = new WeakMap<Socket, Watch>();

  constructor(
    private readonly adminLessonService: AdminLessonService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly wsGateway: WsGateway,
  ) {}

  onModuleInit() {
    this.wsGateway.onWatchLessonEditing((socket, payload) => this.watch(socket, payload));
    this.wsGateway.onDisconnect(async (socket) => {
      const membership = this.watches.get(socket)?.membership;
      this.watches.delete(socket);
      // Socket.IO has already removed all memberships on disconnect.
      if (membership) await this.publishPresence(socket, membership);
    });
  }

  private async publishPresence(socket: Socket, membership: Membership) {
    const { presenceRoom, lessonId, language } = membership;
    try {
      // fetchSockets uses the Redis adapter across instances. Only the count
      // is visible to other editors, never a socket, identity or draft text.
      const members = await socket.nsp.in(presenceRoom).fetchSockets();
      this.wsGateway.emitToRoom(presenceRoom, LESSON_EDITING_SOCKET_EVENTS.PRESENCE, {
        lessonId,
        language,
        count: members.length,
      });
    } catch (error) {
      this.logger.warn(
        `Could not count lesson editors: ${error instanceof Error ? error.name : "unknown"}`,
      );
    }
  }

  private async watch(socket: AuthenticatedSocket, payload: unknown) {
    if (!Value.Check(watchSchema, payload)) return { success: false };
    const previous = this.watches.get(socket);
    if (previous && payload.sequence <= previous.sequence) return { success: false };
    // A navigation can finish authentication before an older join. Remember
    // the latest intent even after a leave so a late join cannot resubscribe.
    const watch: Watch = { sequence: payload.sequence };
    this.watches.set(socket, watch);
    const actor = socket.data.user;
    try {
      if (previous?.membership) {
        const { lessonRoom, courseRoom, presenceRoom } = previous.membership;
        await Promise.all([lessonRoom, courseRoom, presenceRoom].map((room) => socket.leave(room)));
        void this.publishPresence(socket, previous.membership);
      }
      if (payload.lessonId === null) return { success: true };
      const lesson = await this.tenantDbRunnerService.runWithTenant(actor.tenantId, () =>
        this.adminLessonService.getInlineLesson(payload.lessonId, payload.language, actor, {
          includeQuiz: true,
        }),
      );
      if (
        socket.disconnected ||
        this.watches.get(socket) !== watch ||
        lesson.id !== payload.lessonId
      )
        return { success: false };
      const lessonRoom = lessonEditingRoom(actor.tenantId, lesson.id);
      const courseRoom = courseEditingRoom(actor.tenantId, lesson.courseId);
      const presenceRoom = `${lessonRoom}:${payload.language}`;
      watch.membership = {
        lessonId: lesson.id,
        language: payload.language,
        lessonRoom,
        courseRoom,
        presenceRoom,
      };
      await socket.join([lessonRoom, courseRoom, presenceRoom]);
      void this.publishPresence(socket, watch.membership);
      return { success: true, revision: lesson.revision };
    } catch (error) {
      this.logger.debug(
        `Editing room unavailable: ${error instanceof Error ? error.name : "unknown"}`,
      );
      return { success: false };
    }
  }
}
