import { createContext, Fragment, useCallback, useContext, useMemo, useState } from "react";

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

type QuizActions = Pick<LessonEditorActions, "routeId" | "flush" | "savedTitle">;

type LessonEditorContextValue = {
  quizActions: QuizActions | null;
  setQuizActions: (actions: QuizActions | null) => void;
  formBusy: boolean;
  setFormBusy: (busy: boolean) => void;
  editor: Editor | null;
  setEditor: (editor: Editor | null) => void;
  actions: LessonEditorActions | null;
  setActions: (actions: LessonEditorActions | null) => void;
  /** Changes when the open lesson must be loaded again, e.g. after its draft was published. */
  sessionKey: number;
  restartSession: () => void;
};

const LessonEditorContext = createContext<LessonEditorContextValue | null>(null);

export function LessonEditorProvider({ children }: { children: ReactNode }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [actions, setActions] = useState<LessonEditorActions | null>(null);
  const [quizActions, setQuizActions] = useState<QuizActions | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [sessionKey, setSessionKey] = useState(0);
  const restartSession = useCallback(() => setSessionKey((key) => key + 1), []);
  const value = useMemo(
    () => ({
      editor,
      setEditor,
      actions,
      setActions,
      formBusy,
      setFormBusy,
      quizActions,
      setQuizActions,
      sessionKey,
      restartSession,
    }),
    [editor, actions, formBusy, quizActions, sessionKey, restartSession],
  );
  return <LessonEditorContext.Provider value={value}>{children}</LessonEditorContext.Provider>;
}

/** Mounts the open lesson again whenever its session restarts. */
export function LessonEditorSession({ children }: { children: ReactNode }) {
  return <Fragment key={useOptionalLessonEditor()?.sessionKey}>{children}</Fragment>;
}

export const useOptionalLessonEditor = () => useContext(LessonEditorContext);
