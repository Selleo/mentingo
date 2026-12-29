import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOGIN_URL } from "~/modules/Auth/constants";
import { renderWith } from "~/utils/testUtils";

import SignInRestrictedPage from "./SignInRestricted.page";

const { logoutFromServer } = vi.hoisted(() => ({ logoutFromServer: vi.fn() }));

vi.mock("~/modules/Auth/authService", () => ({ authService: { logoutFromServer } }));

const assignLocation = vi.fn();

describe("SignInRestrictedPage", () => {
  const originalLocation = window.location;

  beforeEach(() => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, assign: assignLocation },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
    vi.clearAllMocks();
  });

  it("says that nothing is lost and lets an administrator sign in instead", async () => {
    logoutFromServer.mockResolvedValue(undefined);
    renderWith().render(<SignInRestrictedPage />);

    expect(screen.getByText(/Your account and progress are safe/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign in as an administrator" }));

    expect(logoutFromServer).toHaveBeenCalled();
    await waitFor(() => expect(assignLocation).toHaveBeenCalledWith(LOGIN_URL));
  });
});
