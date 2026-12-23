import { createRemixStub } from "@remix-run/testing";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { ProfileSettingsLinks } from "./ProfileSettingsLinks";

const { availability } = vi.hoisted(() => ({ availability: { hasNotificationSettings: false } }));

vi.mock("~/modules/Dashboard/Settings/hooks/useNotificationSettingsAvailability", () => ({
  useNotificationSettingsAvailability: () => availability,
}));

const renderedSettingsLinks = () => {
  const RemixStub = createRemixStub([{ path: "/", Component: ProfileSettingsLinks }]);
  renderWith({ withQuery: true }).render(<RemixStub />);

  return screen.getAllByRole("link").map((link) => link.getAttribute("href"));
};

describe("ProfileSettingsLinks", () => {
  beforeEach(() => {
    availability.hasNotificationSettings = false;
  });

  it("leaves out the notifications shortcut when that settings tab does not exist", () => {
    expect(renderedSettingsLinks()).toEqual(["/settings?tab=account", "/settings?tab=security"]);
  });

  it("links to the notifications tab when it exists", () => {
    availability.hasNotificationSettings = true;

    expect(renderedSettingsLinks()).toContain("/settings?tab=notifications");
  });
});
