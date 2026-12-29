import { useBeforeUnload, useBlocker } from "@remix-run/react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { createEditableDocument, type EditableDocumentOptions } from "./editableDocument";

// The owner keys this hook by the route document, language and signed-in user.
// Query refetches never replace a live editing session.
export function useEditableDocument<Document extends object>(
  options: EditableDocumentOptions<Document>,
) {
  const [editor] = useState(() => createEditableDocument(options));
  const state = useSyncExternalStore(editor.subscribe, editor.snapshot, editor.snapshot);
  const blocker = useBlocker(editor.hasPending);
  useEffect(() => {
    editor.open();
    const handleVisibility = () => {
      if (document.visibilityState === "hidden" && editor.hasPending()) void editor.flush();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      // Closing the editor is not a navigation, so the blocker does not save it.
      if (editor.hasPending()) void editor.flush();
      editor.close();
    };
  }, [editor]);

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    let active = true;
    void editor.flush().then((saved) => {
      if (!active) return;
      if (saved && !editor.hasPending()) blocker.proceed();
      else blocker.reset();
    });
    return () => {
      active = false;
    };
  }, [blocker, editor]);

  useBeforeUnload(
    useCallback(
      (event) => {
        if (!editor.hasPending()) return;
        event.preventDefault();
        event.returnValue = true;
      },
      [editor],
    ),
  );

  return { editor, state };
}
