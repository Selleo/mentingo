import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { HelpMenu } from "./HelpMenu";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const renderHelpMenu = (onOpenHelpdesk = vi.fn()) => {
  render(
    <MemoryRouter>
      <HelpMenu isHelpdeskOpen={false} onOpenHelpdesk={onOpenHelpdesk} />
    </MemoryRouter>,
  );

  return { onOpenHelpdesk };
};

describe("HelpMenu", () => {
  it("lists information, help and tutorials, and the assistant", async () => {
    renderHelpMenu();

    await userEvent.setup().click(screen.getByRole("button", { name: "topBar.helpMenu" }));

    const items = within(screen.getByRole("menu")).getAllByRole("menuitem");

    expect(items.map((item) => item.textContent)).toEqual([
      "navigationSideBar.providerInformation",
      "helpdesk.title",
      "helpdesk.askAssistant",
    ]);
    expect(items[0]).toHaveAttribute("href", "/provider-information");
    expect(items[2]).toHaveAttribute("href", "/assistant");
  });

  it("opens the helpdesk and hands back the trigger for focus", async () => {
    const { onOpenHelpdesk } = renderHelpMenu();
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "topBar.helpMenu" });

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "helpdesk.title" }));

    expect(onOpenHelpdesk).toHaveBeenCalledWith(trigger);
  });
});
