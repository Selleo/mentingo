import type { AUTH_SOCKET_EVENTS, LessonEditor, PermissionKey } from "@repo/shared";
import type { Socket } from "socket.io";

export interface HeartbeatPayload {
  learningStateId?: string | null;
  lessonId: string;
  courseId: string;
  timestamp: number;
  isActive: boolean;
}

export interface JoinLessonPayload {
  learningStateId?: string | null;
  lessonId: string;
  courseId: string;
}

export interface LeaveLessonPayload {
  learningStateId?: string | null;
  lessonId: string;
}

export interface JoinLiveTrainingPayload {
  liveTrainingId: string;
}

export interface LeaveLiveTrainingPayload {
  liveTrainingId: string;
}

export interface WsUser {
  userId: string;
  sessionId: string;
  sessionVersion: string;
  accessVersion: string;
  email: string;
  roleSlugs: string[];
  permissions: PermissionKey[];
  tenantId: string;
}

export type AuthenticatedSocket = Socket<
  Record<string, never>,
  { [AUTH_SOCKET_EVENTS.SESSION_EXPIRED]: () => void },
  Record<string, never>,
  { user: WsUser; lessonEditor?: LessonEditor }
>;

export type WatchLessonEditingHandler = (
  socket: AuthenticatedSocket,
  payload: unknown,
) => Promise<{ success: boolean; revision?: number }>;
