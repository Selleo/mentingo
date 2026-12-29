import { randomUUID } from "node:crypto";

import { LESSON_EDITING_SOCKET_EVENTS } from "@repo/shared";

import { setupValidation } from "src/utils/setup-validation";

import { LessonEditingPresenceService } from "./lesson-editing-presence.service";
import { courseEditingRoom, lessonEditingRoom } from "./lesson-editing.rooms";

import type { AuthenticatedSocket, WatchLessonEditingHandler } from "src/websocket/websocket.types";

describe("lesson editing socket subscriptions", () => {
  const tenantId = randomUUID();
  const lessonId = randomUUID();
  const courseId = randomUUID();
  const actor = { userId: randomUUID(), tenantId };
  const editor = {
    id: actor.userId,
    firstName: "Anna",
    lastName: "Nowak",
    profilePictureUrl: null,
  };
  const colleague = { ...editor, id: randomUUID(), firstName: "Marek" };
  const lesson = { id: lessonId, courseId, revision: 3 };
  const payload = { sequence: 1, lessonId, language: "en" };
  const lessonRoom = lessonEditingRoom(tenantId, lessonId);
  const presenceRoom = `${lessonRoom}:en`;
  const courseRoom = courseEditingRoom(tenantId, courseId);

  beforeAll(setupValidation);

  function setup() {
    const getInlineLesson = jest.fn().mockResolvedValue(lesson);
    const getEditorProfile = jest.fn().mockResolvedValue({
      id: actor.userId,
      firstName: "Anna",
      lastName: "Nowak",
      avatarReference: "avatar-key",
    });
    const getFileUrl = jest.fn().mockResolvedValue("https://files.test/avatar");
    const runWithTenant = jest.fn(async (_tenantId, operation) => operation());
    const gateway = {
      onWatchLessonEditing: jest.fn<void, [WatchLessonEditingHandler]>(),
      onDisconnect: jest.fn<void, [(socket: AuthenticatedSocket) => Promise<void>]>(),
      emitToRoom: jest.fn(),
    };
    const service = new LessonEditingPresenceService(
      { getInlineLesson } as never,
      { getEditorProfile } as never,
      { getFileUrl } as never,
      { runWithTenant } as never,
      gateway as never,
    );
    service.onModuleInit();
    const [watchHandler] = gateway.onWatchLessonEditing.mock.calls[0];
    const [disconnectHandler] = gateway.onDisconnect.mock.calls[0];
    const fetchSockets = jest
      .fn()
      .mockResolvedValue([
        { data: { user: actor, lessonEditor: editor } },
        { data: { user: actor, lessonEditor: editor } },
        { data: { user: { ...actor, email: "private@example.com" }, lessonEditor: colleague } },
        { data: {} },
      ]);
    const socket = {
      disconnected: false,
      data: { user: actor },
      join: jest.fn(),
      leave: jest.fn(),
      nsp: { in: jest.fn(() => ({ fetchSockets })) },
    };
    const watch = (request: unknown) => watchHandler(socket as never, request);
    const disconnect = () => disconnectHandler(socket as never);
    return { getInlineLesson, runWithTenant, gateway, socket, watch, disconnect, fetchSockets };
  }

  it("uses the authenticated tenant and authorized lesson, and broadcasts who is editing without account details", async () => {
    const { watch, socket, gateway, runWithTenant, getInlineLesson } = setup();
    await expect(watch(payload)).resolves.toEqual({ success: true, revision: 3 });
    expect(runWithTenant).toHaveBeenCalledWith(tenantId, expect.any(Function));
    expect(getInlineLesson).toHaveBeenCalledWith(lessonId, "en", actor, { includeQuiz: true });
    expect(socket.join).toHaveBeenCalledWith([lessonRoom, courseRoom, presenceRoom]);
    expect(socket.data).toMatchObject({
      lessonEditor: { ...editor, profilePictureUrl: "https://files.test/avatar" },
    });
    expect(socket.nsp.in).toHaveBeenCalledWith(presenceRoom);
    expect(gateway.emitToRoom).toHaveBeenCalledWith(
      presenceRoom,
      LESSON_EDITING_SOCKET_EVENTS.PRESENCE,
      {
        lessonId,
        language: "en",
        editors: [
          { ...editor, tabs: 2 },
          { ...colleague, tabs: 1 },
        ],
      },
    );
  });

  it.each([
    { ...payload, tenantId: randomUUID() },
    { ...payload, courseId },
    { ...payload, language: "wrong" },
    { ...payload, lessonId: "malformed" },
    { ...payload, sequence: 0 },
  ])("rejects malformed or forged watch requests before database access (%j)", async (request) => {
    const { watch, getInlineLesson, socket } = setup();
    await expect(watch(request)).resolves.toEqual({ success: false });
    expect(getInlineLesson).not.toHaveBeenCalled();
    expect(socket.join).not.toHaveBeenCalled();
  });

  it("never joins a denied lesson or a superseded published ID", async () => {
    const { watch, getInlineLesson, socket } = setup();
    getInlineLesson.mockRejectedValueOnce(new Error("forbidden"));
    await expect(watch(payload)).resolves.toEqual({ success: false });
    getInlineLesson.mockResolvedValueOnce({ ...lesson, id: randomUUID() });
    await expect(watch({ ...payload, sequence: 2 })).resolves.toEqual({ success: false });
    expect(socket.join).not.toHaveBeenCalled();
  });

  it("leaves only the editor rooms when navigating on a shared connection", async () => {
    const { watch, socket, fetchSockets, gateway } = setup();
    await watch(payload);
    fetchSockets.mockResolvedValueOnce([{ data: { lessonEditor: colleague } }]);
    await expect(watch({ sequence: 2, lessonId: null })).resolves.toEqual({ success: true });
    expect(socket.leave.mock.calls).toEqual([[lessonRoom], [courseRoom], [presenceRoom]]);
    expect(gateway.emitToRoom).toHaveBeenLastCalledWith(
      presenceRoom,
      LESSON_EDITING_SOCKET_EVENTS.PRESENCE,
      { lessonId, language: "en", editors: [{ ...colleague, tabs: 1 }] },
    );
    await expect(watch(payload)).resolves.toEqual({ success: false });
    expect(socket.join).toHaveBeenCalledTimes(1);
  });

  it("ignores an authorization result arriving after the tab has left", async () => {
    const { watch, socket } = setup();
    const joining = watch(payload);
    await watch({ sequence: 2, lessonId: null });
    await expect(joining).resolves.toEqual({ success: false });
    expect(socket.join).not.toHaveBeenCalled();
  });

  it("updates remaining editors on disconnect", async () => {
    const { watch, disconnect, fetchSockets, gateway } = setup();
    await watch(payload);
    fetchSockets.mockResolvedValueOnce([{ data: { lessonEditor: colleague } }]);
    await disconnect();
    expect(gateway.emitToRoom).toHaveBeenLastCalledWith(
      presenceRoom,
      LESSON_EDITING_SOCKET_EVENTS.PRESENCE,
      { lessonId, language: "en", editors: [{ ...colleague, tabs: 1 }] },
    );
  });
});
