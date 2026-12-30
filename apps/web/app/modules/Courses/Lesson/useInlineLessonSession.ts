import { useCallback, useEffect, useState } from "react";

import { sameEditingTarget, useSaveInlineLesson } from "~/api/mutations/useSaveInlineLesson";
import {
  isInlineLessonUnavailable,
  readInlineLesson,
  type InlineLesson,
} from "~/api/queries/useInlineLesson";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";
import { SAVE_STATUS } from "~/modules/Editing/editableDocument.types";
import { useEditableDocument } from "~/modules/Editing/useEditableDocument";
import { useEditingRecovery } from "~/modules/Editing/useEditingRecovery";

import { LESSON_TITLE_MAX_LENGTH } from "./InlineLessonTitle";
import { getBlockIndexAt, getBlockNode } from "./lessonBlocks";
import { useOptionalLessonEditor } from "./LessonEditorContext";
import { useLessonEditingPresence } from "./useLessonEditingPresence";

import type { Editor } from "@tiptap/react";

function recoveryKey(userId: string, lesson: InlineLesson) {
  // IndexedDB is isolated by origin (tenant host). Include support user, locale
  // and lifecycle as well, since publication can preserve the draft UUID.
  return [
    userId,
    lesson.courseId,
    lesson.courseVersionId,
    lesson.versionMinor,
    lesson.id,
    lesson.language,
  ].join(":");
}

export function useInlineLessonSession(routeId: string, userId: string, initial: InlineLesson) {
  const { course } = useCourseAccessProvider();
  const { mutateAsync: save } = useSaveInlineLesson(routeId, userId, course.slug);
  const [tiptap, setTiptap] = useState<Editor | null>(null);
  const [body, setBody] = useState(initial.description);
  const shared = useOptionalLessonEditor();
  const setSharedEditor = shared?.setEditor;
  const setActions = shared?.setActions;
  const {
    recovery,
    keepUnsaved,
    resolve: resolveUnsaved,
  } = useEditingRecovery<InlineLesson>({
    initial,
    keyOf: (lesson) => recoveryKey(userId, lesson),
    isRecoverable: (draft, original) =>
      sameEditingTarget(original, draft.base) &&
      sameEditingTarget(original, draft.value) &&
      typeof draft.value.title === "string" &&
      typeof draft.value.description === "string" &&
      (draft.value.title !== original.title || draft.value.description !== original.description),
  });
  const { editor, state } = useEditableDocument<InlineLesson>({
    initial,
    fields: ["title", "description"],
    save: (base, changes) => save({ base, changes }),
    valid: (value) => Boolean(value.title.trim()) && value.title.length <= LESSON_TITLE_MAX_LENGTH,
    onReplace: (value) => setBody(value.description),
    onChange: keepUnsaved,
  });
  const { base, status, conflict } = state;

  const refresh = useCallback(
    async (revision?: number) => {
      // Own updates can arrive through the outbox before the HTTP response.
      // Wait for that response before deciding whether another read is needed.
      await editor.pendingSave();
      const before = editor.snapshot();
      if (
        (revision !== undefined && revision <= (before.conflict ?? before.base).revision) ||
        before.status === SAVE_STATUS.INVALIDATED
      )
        return;
      try {
        const next = await readInlineLesson(routeId, before.base.language);
        const current = editor.snapshot();
        if (current.base !== before.base || current.status === SAVE_STATUS.SAVING) return;
        if (!sameEditingTarget(before.base, next)) editor.invalidate();
        else if (next.revision > (current.conflict ?? current.base).revision) editor.refresh(next);
      } catch (error) {
        if (isInlineLessonUnavailable(error) && editor.snapshot().base === before.base)
          editor.invalidate();
      }
    },
    [editor, routeId],
  );
  const editors = useLessonEditingPresence(base, refresh, status !== SAVE_STATUS.INVALIDATED);

  useEffect(() => {
    if (!tiptap || !setSharedEditor || !setActions) return;
    setSharedEditor(tiptap);
    setActions({
      routeId,
      savedTitle: base.title,
      getContent: () => editor.snapshot().value,
      getRevision: () => editor.snapshot().base.revision,
      getSelection: () => {
        const { from, to } = tiptap.state.selection;
        return { from, to, text: tiptap.state.doc.textBetween(from, to, " ") };
      },
      getSelectedBlock: () => {
        const index = getBlockIndexAt(tiptap, tiptap.state.selection.from);
        const id = getBlockNode(tiptap, index)?.attrs.authoringBlockId;
        return typeof id === "string" ? id : null;
      },
      flush: editor.flush,
      refresh,
    });
    return () => {
      setSharedEditor(null);
      setActions(null);
    };
  }, [base.title, editor, refresh, routeId, setActions, setSharedEditor, tiptap]);

  const editable = recovery === null && !conflict && status !== SAVE_STATUS.INVALIDATED;

  const resolveRecovery = (restore: boolean) => resolveUnsaved(editor, restore);
  const changeBody = (description: string, structural = false) => {
    // Keep the editor's last emitted HTML while the server normalizes video
    // metadata. Loading a new snapshot explicitly replaces the visible HTML.
    setBody(description);
    editor.update({ description }, structural ? 500 : undefined);
  };
  return {
    editor,
    state,
    editable,
    recovery,
    resolveRecovery,
    tiptap,
    setTiptap,
    body,
    changeBody,
    editors,
  };
}
