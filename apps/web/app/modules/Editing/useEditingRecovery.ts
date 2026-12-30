import { useEffect, useRef, useState } from "react";

import { readRecovery, writeRecovery, type Recovery } from "./recovery";

type EditingRecoveryOptions<Document> = {
  initial: Document;
  keyOf: (document: Document) => string;
  isRecoverable: (draft: Recovery<Document>, initial: Document) => boolean;
};

type RestorableEditor<Document> = { restore: (base: Document, value: Document) => unknown };

/** Keeps unsaved edits in this browser and offers them again after a reload. */
export function useEditingRecovery<Document>(options: EditingRecoveryOptions<Document>) {
  // Like the editing session, the options belong to the document the owner is keyed by.
  const [{ initial, keyOf, isRecoverable }] = useState(options);
  const currentKey = useRef(keyOf(initial));
  // Undefined while the browser storage is being read.
  const [recovery, setRecovery] = useState<Recovery<Document> | null>();

  useEffect(() => {
    let active = true;
    void readRecovery<Document>(keyOf(initial)).then((draft) => {
      if (active) setRecovery(draft && isRecoverable(draft, initial) ? draft : null);
    });
    return () => {
      active = false;
    };
  }, [initial, isRecoverable, keyOf]);

  const keepUnsaved = (base: Document, value: Document | null) => {
    const key = keyOf(base);
    if (key !== currentKey.current) void writeRecovery(currentKey.current, base, null);
    currentKey.current = key;
    void writeRecovery(key, base, value);
  };

  const resolve = (editor: RestorableEditor<Document>, restore: boolean) => {
    if (!recovery) return;
    setRecovery(null);
    if (restore) void editor.restore(recovery.base, recovery.value);
    else void writeRecovery(currentKey.current, initial, null);
  };

  return { recovery, keepUnsaved, resolve };
}
