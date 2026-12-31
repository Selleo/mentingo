import { isEqual } from "lodash-es";

import type {
  DraftEdit,
  LiveCreatorItem,
  LiveCreatorSnapshot,
  CreatorEvent,
} from "./liveCreator.types";

/** Preserve untouched draft items when replaying pending edits on a newer snapshot. */
export function projectDraft(items: LiveCreatorItem[], edits: DraftEdit[]) {
  const projection = new Map(items.map((item) => [item.id, item]));
  for (const edit of edits) {
    for (const id of edit.removeIds ?? []) projection.delete(id);
    for (const item of edit.items) projection.set(item.id, item);
  }
  return [...projection.values()];
}

/** What to apply: the changes, with the unchanged draft items they are built on. */
export function operationsToApply(changes: LiveCreatorItem[], items: LiveCreatorItem[]) {
  const drafted = new Map(items.map((item) => [item.id, item]));
  const ids = new Set(changes.map(({ id }) => id));
  // A set also visits what is added to it on the way.
  for (const id of ids)
    for (const dependency of drafted.get(id)?.dependencies ?? [])
      if (drafted.has(dependency)) ids.add(dependency);
  return [...ids];
}

export function changedItemId(previous: LiveCreatorItem[], next: LiveCreatorItem[]) {
  const old = new Map(previous.map((item) => [item.id, item]));
  return next
    .slice()
    .reverse()
    .find((item) => !isEqual(item, old.get(item.id)))?.id;
}

/** Resync the full snapshot on a gap or turn boundary to restore durable conversation text. */
export function replayCreatorEvents(
  before: LiveCreatorSnapshot,
  events: CreatorEvent[],
): LiveCreatorSnapshot | undefined {
  let next = before;
  for (const event of events) {
    if (event.sequence <= next.sequence) continue;
    if (event.sequence !== next.sequence + 1) return undefined;
    if (event.type === "item.upserted" && event.item) {
      next = {
        ...next,
        items: projectDraft(next.items, [{ items: [event.item] }]),
        // The next full snapshot settles this list, also when AI restores the saved value.
        changedItemIds: next.changedItemIds && [
          ...new Set([...next.changedItemIds, event.item.id]),
        ],
        activeField: { itemId: event.item.id, path: event.fieldPath ?? [] },
        sequence: event.sequence,
        revision: event.revision,
      };
    } else if (event.type === "item.removed" && event.itemId) {
      next = {
        ...next,
        items: next.items.filter((item) => item.id !== event.itemId),
        sequence: event.sequence,
        revision: event.revision,
      };
    } else return undefined;
  }
  return next;
}
