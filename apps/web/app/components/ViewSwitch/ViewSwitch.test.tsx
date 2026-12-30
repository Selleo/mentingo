import { render, screen } from "@testing-library/react";
import { User, Users } from "lucide-react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { ViewSwitch, type ViewSwitchOption } from "./ViewSwitch";

type View = "users" | "groups";

const usersOption: ViewSwitchOption<View> = {
  view: "users",
  path: "/admin/users",
  label: "Users",
  Icon: User,
  count: 7,
};
const groupsOption: ViewSwitchOption<View> = {
  view: "groups",
  path: "/admin/groups",
  label: "Groups",
  Icon: Users,
};

const renderSwitch = (options: ViewSwitchOption<View>[]) =>
  render(
    <MemoryRouter>
      <ViewSwitch label="People" active="users" options={options} transitionName="people" />
    </MemoryRouter>,
  );

describe("ViewSwitch", () => {
  it("marks the current view and links to the other one", () => {
    renderSwitch([usersOption, groupsOption]);

    expect(screen.getByText("Users").closest("[aria-current]")).toHaveTextContent("7");
    expect(screen.queryByRole("link", { name: /Users/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Groups" })).toHaveAttribute("href", "/admin/groups");
  });

  it("renders nothing when only one view is available", () => {
    const { container } = renderSwitch([usersOption]);

    expect(container).toBeEmptyDOMElement();
  });
});
