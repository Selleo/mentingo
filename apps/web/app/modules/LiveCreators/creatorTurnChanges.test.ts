import { expect, it } from "vitest";

import { appendTurnEvents, EMPTY_TURN_CHANGES } from "./creatorTurnChanges";

const edit = (sequence: number, itemId: string) => ({ sequence, type: "item.removed", itemId });

it("keeps every change with the request that made it and leaves out the author's own edits", () => {
  const first = appendTurnEvents(EMPTY_TURN_CHANGES, [
    { sequence: 1, type: "turn.started" },
    edit(2, "lead"),
    edit(3, "lead"),
    { sequence: 4, type: "turn.completed" },
    edit(5, "own"),
  ]);
  expect(first.turns).toEqual([["lead"]]);
  const second = appendTurnEvents(first, [
    edit(5, "own"),
    { sequence: 6, type: "turn.started" },
    { sequence: 7, type: "turn.completed" },
    { sequence: 8, type: "turn.started" },
    edit(9, "lead"),
  ]);
  expect(second).toEqual({ sequence: 9, turns: [["lead"], [], ["lead"]], isOpen: true });
});

it("stops at a gap, so missing events are read again", () => {
  const log = appendTurnEvents(EMPTY_TURN_CHANGES, [
    { sequence: 1, type: "turn.started" },
    edit(3, "lead"),
  ]);
  expect(log).toEqual({ sequence: 1, turns: [[]], isOpen: true });
});
