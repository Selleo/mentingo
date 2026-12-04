import { createRemixStub } from "@remix-run/testing";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { NavigationHeader } from "./NavigationHeader";

vi.mock("../PlatformLogo", () => ({
  PlatformLogo: ({ variant, className }: { variant: string; className: string }) => (
    <span data-testid={`logo-${variant}`} className={className} />
  ),
}));

const renderHeader = (props: { is2xlBreakpoint: boolean; isSidebarCollapsed: boolean }) => {
  const onClose = vi.fn();
  const RemixStub = createRemixStub([
    { path: "/", Component: () => <NavigationHeader {...props} onClose={onClose} /> },
  ]);

  renderWith().render(<RemixStub />);

  return { onClose };
};

describe("navigation header", () => {
  it("shows the full logo and a close button in the mobile drawer", async () => {
    const { onClose } = renderHeader({ is2xlBreakpoint: false, isSidebarCollapsed: false });

    expect(await screen.findByTestId("logo-full")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows only the logo in the desktop sidebar and the signet when it is collapsed", async () => {
    renderHeader({ is2xlBreakpoint: true, isSidebarCollapsed: true });

    expect(await screen.findByTestId("logo-signet")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
