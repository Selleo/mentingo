import { describe, expect, it } from "vitest";

import { editAutomationDraft, projectAutomationDraft } from "./automationDraft";
import {
  editCompetencyCommand,
  projectCatalogPage,
  projectCompetencyDraft,
} from "./competencyDraft";
import { operationsToApply, replayCreatorEvents } from "./liveCreatorDraft";
import { mergeLiveForm } from "./useLiveDraftForm";

import type { LiveCreatorItem, LiveCreatorSnapshot } from "./liveCreator.types";
import type { AutomationDefinition } from "@repo/shared";

const snapshot: LiveCreatorSnapshot = {
  sessionId: "session",
  actorId: "actor",
  domain: "competencies",
  revision: 0,
  sequence: 0,
  status: "generating",
  brief: "",
  turns: [],
  items: [],
};
const capability = (id: string): LiveCreatorItem => ({
  kind: "competency",
  id,
  value: { name: id, levels: [] },
});
const emptyAutomation: AutomationDefinition = {
  name: "",
  description: "",
  workflow: { rootStepId: null, steps: [] },
};

describe("live draft projection", () => {
  it("exposes three competencies before the job profile arrives without mutating domain records", () => {
    const entries = ["First", "Second", "Third"].map(capability);
    const live = replayCreatorEvents(
      snapshot,
      entries.map((item, index) => ({
        type: "item.upserted",
        sequence: index + 1,
        revision: index + 1,
        item,
        fieldPath: ["name"],
      })),
    );
    expect(live?.status).toBe("generating");
    const catalog = { data: [], pagination: { totalItems: 0 } };
    expect(
      projectCatalogPage(catalog, "competency", live?.items ?? [], {}, (item) =>
        projectCompetencyDraft(item, []),
      ).data.map((row) => row.name),
    ).toEqual(["First", "Second", "Third"]);
    expect(catalog.data).toHaveLength(0);
    expect(live?.activeField).toEqual({ itemId: "Third", path: ["name"] });
    const profile: LiveCreatorItem = {
      kind: "profile",
      id: "profile",
      value: { name: "Operator" },
    };
    if (!live) throw Error("missing snapshot");
    expect(
      replayCreatorEvents(live, [
        { sequence: 4, revision: 4, type: "item.upserted", item: profile },
      ])?.items,
    ).toEqual([...entries, profile]);
  });

  it("counts draft profiles requiring a new competency once across its levels", () => {
    const item = capability("dock");
    const profile: LiveCreatorItem = {
      id: "inspector",
      kind: "profile",
      value: {
        requirements: [
          { competencyId: "dock", levelId: "basic" },
          { competencyId: "dock", levelId: "advanced" },
        ],
      },
    };
    expect(
      projectCompetencyDraft(item, [profile, { ...profile, id: "removed", operation: "delete" }])
        ?.trackCount,
    ).toBe(1);
  });

  it("deduplicates old events, restores from a snapshot on a gap or terminal event", () => {
    const live = { ...snapshot, sequence: 2, items: [capability("A")] };
    expect(
      replayCreatorEvents(live, [{ sequence: 2, revision: 1, type: "item.removed", itemId: "A" }]),
    ).toBe(live);
    expect(
      replayCreatorEvents(live, [{ sequence: 4, revision: 2, type: "item.removed", itemId: "A" }]),
    ).toBeUndefined();
    expect(
      replayCreatorEvents(live, [{ sequence: 3, revision: 2, type: "turn.completed" }]),
    ).toBeUndefined();
    expect(
      replayCreatorEvents(live, [{ sequence: 3, revision: 2, type: "item.removed", itemId: "A" }])
        ?.items,
    ).toEqual([]);
  });

  it("preserves typed fields and manual removals as AI adds requirements", () => {
    const first = { id: "first", name: "Level 1" },
      second = { id: "second", name: "Level 2" };
    expect(
      mergeLiveForm(
        { name: "", levels: [first, second] },
        { name: "My title", levels: [second] },
        {
          name: "AI title",
          levels: [first, { ...second, name: "Updated" }, { id: "added", name: "New" }],
        },
      ),
    ).toEqual({
      name: "My title",
      levels: [
        { ...second, name: "Updated" },
        { id: "added", name: "New" },
      ],
    });
  });

  it("applies a restored element only when a change is built on it", () => {
    const restored = capability("restored");
    const other = capability("other");
    const profile = { ...capability("job"), dependencies: ["restored", "saved-elsewhere"] };
    const items = [restored, other, profile];
    expect(operationsToApply([profile], items)).toEqual(["job", "restored"]);
    expect(operationsToApply([other], items)).toEqual(["other"]);
  });

  it("removes a new item privately and refuses person-level commands", () => {
    expect(
      editCompetencyCommand(
        { operation: "delete_competency", id: "A", revision: 0 },
        [capability("A")],
        () => "ignored",
      ).edit,
    ).toEqual({ items: [], removeIds: ["A"] });
    expect(() =>
      editCompetencyCommand(
        { operation: "assign_tracks", trackIds: ["job"], subjectId: "person" },
        [],
        () => "ignored",
      ),
    ).toThrow();
  });

  it("renders a partial native workflow and emits only changed steps on manual edit", () => {
    const step: LiveCreatorItem = {
      id: "root",
      kind: "step",
      value: { type: "trigger", parentId: null, position: 0, config: { eventKind: "welcome" } },
    };
    const header: LiveCreatorItem = {
      id: "workflow",
      kind: "automation",
      value: { rootStepId: "root", name: "Welcome" },
    };
    const first = projectAutomationDraft(emptyAutomation, [header, step]);
    expect(first.workflow.rootStepId).toBe("root");
    expect(first.workflow.steps.map((entry) => entry.id)).toEqual(["root"]);
    const next = projectAutomationDraft(first, [
      {
        id: "condition",
        kind: "step",
        value: { parentId: "root", type: "condition", position: 0, config: { field: "group" } },
      },
    ]);
    expect(
      editAutomationDraft(first, next, [header, step], "workflow").items.map((item) => item.id),
    ).toEqual(["condition"]);
    expect(emptyAutomation.workflow.steps).toEqual([]);
  });
});
