import { describe, expect, it } from "vitest";

import { getDraftItemTab, parseWorkspaceTab } from "./competenciesWorkspace.utils";

import type { LiveCreatorItem } from "~/modules/LiveCreators/liveCreator.types";

const ADMIN = { canManage: true, canPlan: true };
const MANAGER = { canManage: false, canPlan: true };
const LEARNER = { canManage: false, canPlan: false };

describe("parseWorkspaceTab", () => {
  it.each([
    ["competencies", "catalog"],
    ["tracks", "tracks"],
    ["categories", "setup"],
    ["expiry", "setup"],
    [null, "setup"],
  ])("opens the tab that replaced the setup section %s", (section, tab) => {
    expect(parseWorkspaceTab("setup", ADMIN, section)).toBe(tab);
  });

  it.each(["catalog", "tracks", "setup"])("keeps %s for administrators only", (tab) => {
    expect(parseWorkspaceTab(tab, ADMIN)).toBe(tab);
    expect(parseWorkspaceTab(tab, MANAGER)).toBe("overview");
    expect(parseWorkspaceTab(tab, LEARNER)).toBe("own");
  });

  it("does not open a former setup section for people who cannot manage", () => {
    expect(parseWorkspaceTab("setup", LEARNER, "competencies")).toBe("own");
  });
});

const element = (id: string, kind: LiveCreatorItem["kind"], value = {}): LiveCreatorItem => ({
  id,
  kind,
  value,
});

it("finds the tab where each draft element shows", () => {
  const items = [
    element("used", "category"),
    element("empty", "category"),
    element("talks", "competency", { categoryId: "used" }),
    element("lead", "profile"),
    element("expiry", "settings"),
  ];
  expect(items.map((item) => getDraftItemTab(item, items))).toEqual([
    "catalog",
    "setup",
    "catalog",
    "tracks",
    "setup",
  ]);
});
