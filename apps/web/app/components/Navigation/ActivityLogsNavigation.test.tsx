import { PERMISSIONS } from "@repo/shared";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "~/components/ui/tooltip";

import { NAVIGATION_HANDLES } from "../../../e2e/data/navigation/handles";

import { AccountMenu } from "./AccountMenu";
import { NavigationFooter } from "./NavigationFooter";

const state = vi.hoisted(() => ({ canReadActivityLogs: true }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("~/api/mutations", () => ({ useLogoutUser: () => ({ mutate: vi.fn() }) }));
vi.mock("~/api/queries", () => ({
  useCurrentUser: () => ({
    data: { id: "user", firstName: "Test", lastName: "Admin", roleSlugs: ["student", "admin"] },
  }),
}));
vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: ({ required }: { required: string[] }) => ({
    hasAccess: required.includes(PERMISSIONS.ACTIVITY_LOG_READ) && state.canReadActivityLogs,
  }),
}));
vi.mock("~/modules/Notifications/components", () => ({ NotificationsNavigationItem: () => null }));
vi.mock("../UserProfile/UserAvatar", () => ({ UserAvatar: () => null }));

const renderWithRouter = (children: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={["/admin/activity-logs"]}>
      <TooltipProvider>{children}</TooltipProvider>
    </MemoryRouter>,
  );

const renderAccountMenu = () => renderWithRouter(<AccountMenu />);

const renderFooter = () =>
  renderWithRouter(<NavigationFooter setIsMobileNavOpen={vi.fn()} showNavigationLabels />);

describe("Account menu and mobile account items", () => {
  beforeEach(() => {
    state.canReadActivityLogs = true;
  });

  it("shows the user's name and highest system role on the account menu trigger", () => {
    renderAccountMenu();

    const trigger = screen.getByTestId(NAVIGATION_HANDLES.PROFILE_FOOTER);

    expect(trigger).toHaveTextContent("Test Admin");
    expect(trigger).toHaveTextContent("common.roles.admin");
  });

  it("leaves activity logs to the sidebar Oversight section", async () => {
    renderFooter();
    expect(
      screen.queryByRole("link", { name: "navigationSideBar.activityLogs" }),
    ).not.toBeInTheDocument();

    renderAccountMenu();
    await userEvent.setup().click(screen.getByTestId(NAVIGATION_HANDLES.PROFILE_FOOTER));
    expect(
      screen.queryByRole("menuitem", { name: "navigationSideBar.activityLogs" }),
    ).not.toBeInTheDocument();
  });
});
