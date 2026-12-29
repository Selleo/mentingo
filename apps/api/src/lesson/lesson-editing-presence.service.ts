import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { LESSON_EDITING_SOCKET_EVENTS } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

import { UUIDSchema, type UUIDType } from "src/common";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";
import { FileService } from "src/file/file.service";
import { IMAGE_QUALITY } from "src/file/image-variants/image-variant.constants";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { WsGateway } from "src/websocket/websocket.gateway";

import { courseEditingRoom, lessonEditingRoom } from "./lesson-editing.rooms";
import { AdminLessonRepository } from "./repositories/adminLesson.repository";
import { AdminLessonService } from "./services/adminLesson.service";

import type { LessonEditingPresence, LessonEditor } from "@repo/shared";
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
    private readonly adminLessonRepository: AdminLessonRepository,
    private readonly fileService: FileService,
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
      // fetchSockets uses the Redis adapter across instances. The room holds only
      // authorized editors of this lesson, who see names and photos, never draft text.
      const members = await socket.nsp.in(presenceRoom).fetchSockets();
      const editors = new Map<string, LessonEditingPresence["editors"][number]>();
      for (const { data } of members) {
        const editor: LessonEditor | undefined = data.lessonEditor;
        if (!editor) continue;
        editors.set(editor.id, { ...editor, tabs: (editors.get(editor.id)?.tabs ?? 0) + 1 });
      }
      this.wsGateway.emitToRoom(presenceRoom, LESSON_EDITING_SOCKET_EVENTS.PRESENCE, {
        lessonId,
        language,
        editors: [...editors.values()],
      } satisfies LessonEditingPresence);
    } catch (error) {
      this.logger.warn(
        `Could not list lesson editors: ${error instanceof Error ? error.name : "unknown"}`,
      );
    }
  }

  private async getEditor(userId: UUIDType): Promise<LessonEditor | undefined> {
    const profile = await this.adminLessonRepository.getEditorProfile(userId);
    if (!profile) return undefined;
    const { avatarReference, ...editor } = profile;
    const profilePictureUrl = avatarReference
      ? await this.fileService.getFileUrl(avatarReference, { quality: IMAGE_QUALITY.XXS })
      : null;
    return { ...editor, profilePictureUrl };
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
      const { lesson, editor } = await this.tenantDbRunnerService.runWithTenant(
        actor.tenantId,
        async () => ({
          lesson: await this.adminLessonService.getInlineLesson(
            payload.lessonId,
            payload.language,
            actor,
            { includeQuiz: true },
          ),
          editor: await this.getEditor(actor.userId),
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
      socket.data.lessonEditor = editor;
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
