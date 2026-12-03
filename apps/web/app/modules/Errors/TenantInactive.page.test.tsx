import { createRemixStub } from "@remix-run/testing";
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import TenantInactivePage from "./TenantInactive.page";

const INACTIVE_NOTICE = /This workspace is currently inactive/;
const ACCESS_ENDED_PAGE_URL = "https://platform.example.com/trial-ended/token";

const accessEndedPage = vi.hoisted(() => ({
  state: { data: undefined as { url: string | null } | undefined, isPending: true },
}));

vi.mock("~/api/queries/useTenantAccessEndedPage", () => ({
  useTenantAccessEndedPage: () => accessEndedPage.state,
}));

const replaceLocation = vi.fn();

function renderPage() {
  const Router = createRemixStub([{ path: "/tenant-inactive", Component: TenantInactivePage }]);

  return renderWith().render(<Router initialEntries={["/tenant-inactive"]} />);
}

describe("TenantInactivePage", () => {
  const originalLocation = window.location;

  beforeEach(() => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, replace: replaceLocation },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
    replaceLocation.mockReset();
  });

  it("sends people to the access ended page when the tenant has one", async () => {
    accessEndedPage.state = { data: { url: ACCESS_ENDED_PAGE_URL }, isPending: false };

    renderPage();

    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith(ACCESS_ENDED_PAGE_URL));
    expect(screen.queryByText(INACTIVE_NOTICE)).not.toBeInTheDocument();
  });

  it("shows the inactive notice when the tenant has no access ended page", async () => {
    accessEndedPage.state = { data: { url: null }, isPending: false };

    renderPage();

    expect(await screen.findByText(INACTIVE_NOTICE)).toBeInTheDocument();
    expect(replaceLocation).not.toHaveBeenCalled();
  });
});
