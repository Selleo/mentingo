import type { CreatorEvent } from "./liveCreator.types";

/** Which elements each request changed, read from the session's ordered events. */
export type CreatorTurnChanges = {
  sequence: number;
  /** Element ids per request, in the order the author sent them. */
  turns: string[][];
  isOpen: boolean;
};

export const EMPTY_TURN_CHANGES: CreatorTurnChanges = { sequence: 0, turns: [], isOpen: false };

/** The author's own edits happen between requests, so they belong to none. */
export function appendTurnEvents(
  log: CreatorTurnChanges,
  events: Pick<CreatorEvent, "sequence" | "type" | "item" | "itemId">[],
): CreatorTurnChanges {
  let { sequence, isOpen } = log;
  const turns = [...log.turns];
  for (const event of events) {
    if (event.sequence <= sequence) continue;
    // A gap is filled by reading the events again from the last known one.
    if (event.sequence !== sequence + 1) break;
    sequence = event.sequence;
    if (event.type === "turn.started") {
      turns.push([]);
      isOpen = true;
    } else if (event.type.startsWith("turn.")) isOpen = false;
    const id = event.item?.id ?? event.itemId;
    const current = turns.at(-1);
    if (isOpen && id && current && !current.includes(id))
      turns[turns.length - 1] = [...current, id];
  }
  return { sequence, turns, isOpen };
}
