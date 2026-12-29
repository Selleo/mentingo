import { randomUUID } from "node:crypto";

import { LESSON_EDITING_SOCKET_EVENTS, SUPPORTED_LANGUAGES } from "@repo/shared";

import {
  CourseDraftDiscardedEvent,
  CourseDraftStartedEvent,
  CourseVersionPublishedEvent,
  DeleteLessonEvent,
  UpdateLessonEvent,
} from "src/events";

import { LessonEditingHandler } from "./lesson-editing.handler";
import { courseEditingRoom, lessonEditingRoom } from "./lesson-editing.rooms";

import type { UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";

describe("committed lesson editing events", () => {
  const tenantId = randomUUID() as UUIDType;
  const lessonId = randomUUID() as UUIDType;
  const courseId = randomUUID() as UUIDType;
  const actor = { tenantId, userId: randomUUID(), email: "author@example.test" } as ActorUserType;
  const lesson = { title: "Author's title", description: "<p>Body</p>" };
  const draft = { actor, courseId, courseVersionId: randomUUID() as UUIDType };
  const change = {
    actor,
    lessonId,
    previousLessonData: null,
    updatedLessonData: lesson as never,
  };
  const inline = new UpdateLessonEvent({
    ...change,
    inline: { language: SUPPORTED_LANGUAGES.EN, revision: 3, descriptionChanged: true },
  });

  function setup() {
    const emitToRoom = jest.fn();
    const refreshLesson = jest.fn();
    const getLesson = jest.fn();
    const handler = new LessonEditingHandler(
      { emitToRoom } as never,
      { refreshLesson } as never,
      { getLesson } as never,
    );
    return { handler, emitToRoom, refreshLesson, getLesson };
  }

  it("announces only the ID and revision and indexes the committed change", async () => {
    const { handler, getLesson, emitToRoom, refreshLesson } = setup();
    getLesson.mockResolvedValue([{ ...lesson, contentRevision: 3 }]);
    await handler.handleOutboxEvent(inline);
    expect(emitToRoom).toHaveBeenCalledWith(
      LESSON_EDITING_SOCKET_EVENTS.UPDATED,
      lessonEditingRoom(tenantId, lessonId),
      { lessonId, revision: 3 },
    );
    expect(getLesson).toHaveBeenCalledWith(lessonId, SUPPORTED_LANGUAGES.EN);
    expect(refreshLesson).toHaveBeenCalledWith(lessonId);
  });

  it("skips removed or superseded content and keeps pending indexing for unchanged text", async () => {
    const { handler, getLesson, refreshLesson } = setup();
    getLesson
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ ...lesson, title: "Newer", contentRevision: 4 }])
      .mockResolvedValueOnce([{ ...lesson, contentRevision: 5 }]);
    await handler.handleOutboxEvent(inline);
    await handler.handleOutboxEvent(inline);
    expect(refreshLesson).not.toHaveBeenCalled();
    await handler.handleOutboxEvent(inline);
    expect(refreshLesson).toHaveBeenCalledTimes(1);
  });

  it("invalidates both legacy updates and deletions without exposing the content", async () => {
    const { handler, getLesson, emitToRoom } = setup();
    await handler.handleOutboxEvent(new UpdateLessonEvent(change));
    await handler.handleOutboxEvent(
      new DeleteLessonEvent({ actor, lessonId, courseId, lessonName: lesson.title }),
    );
    expect(emitToRoom.mock.calls).toEqual([
      [
        LESSON_EDITING_SOCKET_EVENTS.UPDATED,
        lessonEditingRoom(tenantId, lessonId),
        { lessonId, revision: undefined },
      ],
      [LESSON_EDITING_SOCKET_EVENTS.UPDATED, lessonEditingRoom(tenantId, lessonId), { lessonId }],
    ]);
    expect(getLesson).not.toHaveBeenCalled();
  });

  it("asks the course's editors to recheck the active version for every lifecycle change", async () => {
    const { handler, emitToRoom } = setup();
    for (const event of [
      new CourseDraftStartedEvent(draft),
      new CourseDraftDiscardedEvent(draft),
      new CourseVersionPublishedEvent(draft as never),
    ]) {
      await handler.handleOutboxEvent(event);
      expect(emitToRoom).toHaveBeenLastCalledWith(
        LESSON_EDITING_SOCKET_EVENTS.VERSION_CHANGED,
        courseEditingRoom(tenantId, courseId),
        { courseId },
      );
    }
    expect(emitToRoom).toHaveBeenCalledTimes(3);
  });
});
