import { LESSON_EDITING_SOCKET_EVENTS } from "@repo/shared";
import { useEffect, useState } from "react";

import { refreshCourseVersionOverview } from "~/api/queries/admin/useCourseVersionOverview";
import { acquireSocket, releaseSocket } from "~/api/socket";

import type { LessonEditingPresence } from "@repo/shared";
import type { InlineLesson } from "~/api/queries/useInlineLesson";

let watchSequence = 0;

export function useLessonEditingPresence(
  lesson: Pick<InlineLesson, "id" | "courseId" | "language">,
  refresh: (revision?: number) => Promise<void>,
  enabled: boolean,
) {
  const [editors, setEditors] = useState<LessonEditingPresence["editors"]>([]);
  const { id, language, courseId } = lesson;
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const socket = acquireSocket();
    const reload = () => {
      if (active) void refresh();
    };
    const join = () => {
      // Read after joining so reconnects catch up even when a publish or
      // discard was missed while the socket was offline.
      socket
        .timeout(10000)
        .emit(
          LESSON_EDITING_SOCKET_EVENTS.WATCH,
          { lessonId: id, language, sequence: ++watchSequence },
          reload,
        );
    };
    const presence = (event: LessonEditingPresence) => {
      if (event.lessonId === id && event.language === language) setEditors(event.editors);
    };
    const reset = () => setEditors([]);
    const update = (event: { lessonId: string; revision?: number }) => {
      if (event.lessonId === id) void refresh(event.revision);
    };
    const versionChanged = (event: { courseId: string }) => {
      if (event.courseId !== courseId) return;
      void refreshCourseVersionOverview(courseId);
      reload();
    };
    socket.on("connect", join);
    socket.on("disconnect", reset);
    socket.on(LESSON_EDITING_SOCKET_EVENTS.PRESENCE, presence);
    socket.on(LESSON_EDITING_SOCKET_EVENTS.UPDATED, update);
    socket.on(LESSON_EDITING_SOCKET_EVENTS.VERSION_CHANGED, versionChanged);
    window.addEventListener("focus", reload);
    if (socket.connected) join();
    else socket.connect();
    return () => {
      active = false;
      window.removeEventListener("focus", reload);
      socket.off("connect", join);
      socket.off("disconnect", reset);
      socket.off(LESSON_EDITING_SOCKET_EVENTS.PRESENCE, presence);
      socket.off(LESSON_EDITING_SOCKET_EVENTS.UPDATED, update);
      socket.off(LESSON_EDITING_SOCKET_EVENTS.VERSION_CHANGED, versionChanged);
      if (socket.connected)
        socket.emit(LESSON_EDITING_SOCKET_EVENTS.WATCH, {
          lessonId: null,
          sequence: ++watchSequence,
        });
      releaseSocket();
      reset();
    };
  }, [courseId, enabled, id, language, refresh]);
  return editors;
}
