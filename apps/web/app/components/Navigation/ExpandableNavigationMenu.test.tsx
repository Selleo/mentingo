import { createRemixStub } from "@remix-run/testing";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "~/components/ui/tooltip";
import { renderWith } from "~/utils/testUtils";

import { ExpandableNavigationMenu } from "./ExpandableNavigationMenu";
import { useNavigationStore } from "./stores/navigationStore";

vi.mock("~/components/Icon", () => ({ Icon: () => null }));

const renderSection = ({ collapsed = false }: { collapsed?: boolean } = {}) => {
  const RemixStub = createRemixStub([
    {
      path: "/",
      Component: () => (
        <TooltipProvider>
          <ExpandableNavigationMenu
            items={[
              { label: "Courses", link: "/courses", iconName: "Info" },
              { label: "Groups", link: "/groups", iconName: "Info" },
            ]}
            setIsMobileNavOpen={vi.fn()}
            expandableLabel="Manage"
            expandableIcon="Info"
            isExpandable
            showNavigationLabels={!collapsed}
            shouldShowTooltips={collapsed}
            isSidebarCollapsed={collapsed}
          />
        </TooltipProvider>
      ),
    },
  ]);

  return renderWith().render(<RemixStub />);
};

beforeEach(() => {
  useNavigationStore.setState({ collapsedSections: [] });
});

describe("ExpandableNavigationMenu keyboard order", () => {
  it("gives the group trigger a single Tab stop", async () => {
    useNavigationStore.setState({ collapsedSections: ["Info"] });

    const user = userEvent.setup();

    renderSection();

    await user.tab();

    expect(await screen.findByRole("button", { name: "Manage" })).toHaveFocus();

    await user.tab();

    expect(document.body).toHaveFocus();
  });
});

describe("ExpandableNavigationMenu section", () => {
  it("starts open and hides and shows every item from its name", async () => {
    const user = userEvent.setup();

    renderSection();

    const toggle = await screen.findByRole("button", { name: "Manage" });

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Courses" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Groups" })).toBeVisible();

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Courses" })).not.toBeInTheDocument();
    expect(useNavigationStore.getState().collapsedSections).toEqual(["Info"]);

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(useNavigationStore.getState().collapsedSections).toEqual([]);
  });

  it("keeps every item reachable in the collapsed sidebar without a section toggle", async () => {
    renderSection({ collapsed: true });

    expect(await screen.findByRole("link", { name: "Courses" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Groups" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Manage" })).not.toBeInTheDocument();
  });
});
