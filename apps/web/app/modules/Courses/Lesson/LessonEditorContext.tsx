import { createContext, useContext, useMemo, useState } from "react";

import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";
import type { InlineLesson } from "~/api/queries/useInlineLesson";

/** Authoring bridge. An assistant can flush first, then target the confirmed
 * version and stable block without taking ownership of the editor's draft. */
export type LessonEditorActions = {
  routeId: string;
  savedTitle: string;
  getContent: () => InlineLesson;
  getRevision: () => number;
  getSelection: () => { from: number; to: number; text: string };
  getSelectedBlock: () => string | null;
  flush: () => Promise<boolean>;
  refresh: () => Promise<void>;
};

type LessonEditorContextValue = {
  editor: Editor | null;
  setEditor: (editor: Editor | null) => void;
  actions: LessonEditorActions | null;
  setActions: (actions: LessonEditorActions | null) => void;
};

const LessonEditorContext = createContext<LessonEditorContextValue | null>(null);

export function LessonEditorProvider({ children }: { children: ReactNode }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [actions, setActions] = useState<LessonEditorActions | null>(null);
  const value = useMemo(() => ({ editor, setEditor, actions, setActions }), [editor, actions]);
  return <LessonEditorContext.Provider value={value}>{children}</LessonEditorContext.Provider>;
}

export const useOptionalLessonEditor = () => useContext(LessonEditorContext);
