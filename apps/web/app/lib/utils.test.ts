import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn with Mentingo design token utilities", () => {
  it("lets a later radius replace a design system radius", () => {
    expect(cn("rounded-mds-inner", "rounded-lg")).toBe("rounded-lg");
    expect(cn("rounded-lg", "rounded-mds-card")).toBe("rounded-mds-card");
  });

  it("resolves design system spacing against Tailwind spacing", () => {
    expect(cn("px-4", "px-mds-24")).toBe("px-mds-24");
    expect(cn("h-10", "h-mds-button-height-small")).toBe("h-mds-button-height-small");
  });

  it("keeps a design system font size apart from a text colour", () => {
    expect(cn("text-sm", "text-mds-h2", "text-mds-text")).toBe("text-mds-h2 text-mds-text");
  });

  it("lets the focus ring shadow replace a Tailwind shadow", () => {
    expect(cn("shadow-sm", "shadow-mds-focus-ring")).toBe("shadow-mds-focus-ring");
  });
});
