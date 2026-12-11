import { createContext, useContext, useMemo, useState } from "react";

import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";

// Shares the lesson text editor of the edit mode mock between the lesson content and the AI panel
// in the side column. The editor is set only while the lesson is being edited.

type LessonEditorContextValue = {
  editor: Editor | null;
  setEditor: (editor: Editor | null) => void;
};

const LessonEditorContext = createContext<LessonEditorContextValue | null>(null);

export function LessonEditorProvider({ children }: { children: ReactNode }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const value = useMemo(() => ({ editor, setEditor }), [editor]);

  return <LessonEditorContext.Provider value={value}>{children}</LessonEditorContext.Provider>;
}

/** The shared lesson editor, or null outside a lesson page. */
export const useOptionalLessonEditor = () => useContext(LessonEditorContext);
