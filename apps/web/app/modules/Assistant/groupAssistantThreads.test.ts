import { describe, expect, it } from "vitest";

import { groupAssistantThreads } from "./groupAssistantThreads";

const now = new Date("2026-12-28T12:00:00");

const buildThread = (id: string, updatedAt: string) => ({
  id,
  title: id,
  archived: false,
  createdAt: updatedAt,
  updatedAt,
});

describe("groupAssistantThreads", () => {
  it("groups conversations by calendar day and keeps their order", () => {
    const groups = groupAssistantThreads(
      [
        buildThread("morning", "2026-12-28T00:05:00"),
        buildThread("last-night", "2026-12-27T23:55:00"),
        buildThread("six-days", "2026-12-22T09:00:00"),
        buildThread("week", "2026-12-21T09:00:00"),
      ],
      now,
    );

    expect(groups.map(({ period, threads }) => [period, threads.map(({ id }) => id)])).toEqual([
      ["today", ["morning"]],
      ["last7Days", ["last-night", "six-days"]],
      ["earlier", ["week"]],
    ]);
  });

  it("leaves out empty periods", () => {
    expect(groupAssistantThreads([], now)).toEqual([]);
    expect(groupAssistantThreads([buildThread("old", "2025-01-01T09:00:00")], now)).toHaveLength(1);
  });
});
