import { describe, expect, it } from "vitest";

import { getPrimarySystemRoleLabel } from "./getSystemRoleLabel";

import type { TFunction } from "i18next";

const t = ((key: string) => key) as unknown as TFunction;

describe("getPrimarySystemRoleLabel", () => {
  it("returns the highest system role", () => {
    expect(getPrimarySystemRoleLabel(["student", "content_creator"], t)).toBe(
      "common.roles.contentCreator",
    );
    expect(getPrimarySystemRoleLabel(["student", "admin"], t)).toBe("common.roles.admin");
  });

  it("returns null for users with only custom roles", () => {
    expect(getPrimarySystemRoleLabel(["sales-team"], t)).toBeNull();
    expect(getPrimarySystemRoleLabel([], t)).toBeNull();
  });
});
