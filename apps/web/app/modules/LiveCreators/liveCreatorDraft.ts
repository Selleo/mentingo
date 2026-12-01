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

/** Only dependent operations are excluded; shared prerequisites remain selectable. */
export function excludedOperations(items: LiveCreatorItem[], skipped: readonly string[]) {
  const excluded = new Set(skipped);
  const headerId = items.find((item) => item.kind === "automation")?.id;
  const dependencies = new Map(
    items.map((item) => {
      const ids = new Set(item.dependencies ?? []);
      const value = item.value;
      if (item.kind === "competency" && typeof value.categoryId === "string")
        ids.add(value.categoryId);
      if (item.kind === "profile" && Array.isArray(value.requirements)) {
        for (const row of value.requirements)
          if (typeof row?.competencyId === "string") ids.add(row.competencyId);
      }
      if (item.kind === "step") {
        if (headerId) ids.add(headerId);
        if (typeof value.parentId === "string") ids.add(value.parentId);
        const config = value.config as { template?: { id?: string } } | null;
        if (typeof config?.template?.id === "string") ids.add(config.template.id);
      }
      return [item.id, [...ids]] as const;
    }),
  );
  let count;
  do {
    count = excluded.size;
    for (const item of items) {
      if (dependencies.get(item.id)?.some((id) => excluded.has(id))) excluded.add(item.id);
    }
  } while (count !== excluded.size);
  return excluded;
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
