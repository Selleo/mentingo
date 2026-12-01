import { useState, useRef } from "react";
import { useTranslation } from "react-i18next";

import { LiveCreatorContext } from "./liveCreatorContext";
import { changedItemId, projectDraft } from "./liveCreatorDraft";
import { mergeLiveForm } from "./useLiveDraftForm";

import type { DraftEdit, LiveCreatorSnapshot } from "./liveCreator.types";
import type { ReactNode } from "react";

type PendingEdit = { id: string; change: DraftEdit };

export function CreatorSessionProvider({
  snapshot,
  submitEdit,
  children,
}: {
  snapshot: LiveCreatorSnapshot;
  submitEdit: (
    edit: DraftEdit,
    commandId: string,
    expectedRevision: number,
  ) => Promise<LiveCreatorSnapshot>;
  children: ReactNode;
}) {
  const [pending, setPending] = useState<PendingEdit[]>([]);
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const queuedCount = useRef(0);
  const chain = useRef(Promise.resolve());
  const latest = useRef(snapshot);
  const [observed, setObserved] = useState(snapshot);
  const [activeItemId, setActiveItemId] = useState<string>();
  if (snapshot.sequence > latest.current.sequence) latest.current = snapshot;
  if (snapshot !== observed) {
    setObserved(snapshot);
    if (snapshot.sequence > observed.sequence) {
      const changed = changedItemId(observed.items, snapshot.items);
      if (changed) setActiveItemId(changed);
    }
  }

  const visibleItems = projectDraft(
    snapshot.items,
    pending.map((entry) => entry.change),
  );
  function edit(change: DraftEdit) {
    const id = crypto.randomUUID();
    const requestedRevision = latest.current.revision;
    const queued = queuedCount.current > 0;
    queuedCount.current++;
    setFailed(false);
    setPending((list) => [...list, { id, change }]);
    const task = chain.current.then(async () => {
      try {
        // Merge a queued keystroke into the last acknowledged item so a sibling AI field survives.
        const patch = queued
          ? {
              ...change,
              items: change.items.map((item) => {
                const base = visibleItems.find((entry) => entry.id === item.id);
                const current = latest.current.items.find((entry) => entry.id === item.id);
                if (!base || !current || item.operation === "delete") return item;
                return {
                  ...current,
                  ...item,
                  value: mergeLiveForm(base.value, item.value, current.value) as typeof item.value,
                };
              }),
            }
          : change;
        const updated = await submitEdit(
          patch,
          id,
          queued ? latest.current.revision : requestedRevision,
        );
        if (updated.sequence >= latest.current.sequence) latest.current = updated;
      } catch (error) {
        setFailed(true);
        throw error;
      } finally {
        queuedCount.current--;
        setPending((list) => list.filter((entry) => entry.id !== id));
      }
    });
    chain.current = task.catch(() => undefined);
    return task;
  }
  return (
    <LiveCreatorContext.Provider
      value={{
        snapshot: {
          ...snapshot,
          items: visibleItems,
        },
        editing: pending.length > 0,
        editFailed: failed,
        activeItemId,
        edit,
      }}
    >
      {failed && (
        <p role="alert" className="px-4 py-2 text-sm text-error-700">
          {t("liveCreator.failed")}
        </p>
      )}
      {children}
    </LiveCreatorContext.Provider>
  );
}
