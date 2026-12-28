import { describe, expect, it } from "vitest";

import { isConfigurationTab, parseWorkspaceTab } from "./competenciesWorkspace.utils";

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

it("keeps an AI draft open on every configuration tab", () => {
  expect(["catalog", "tracks", "setup"].every(isConfigurationTab)).toBe(true);
  expect(isConfigurationTab("overview")).toBe(false);
});
