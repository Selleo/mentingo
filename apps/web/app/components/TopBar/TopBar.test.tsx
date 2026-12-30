import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { useNavigationStore } from "../Navigation/stores/navigationStore";

import { useBreadcrumbsStore } from "./breadcrumbsStore";
import { TopBar } from "./TopBar";

const media = vi.hoisted(() => ({ isDesktop: true, isTabletOrWider: true }));

vi.mock("~/hooks/useMediaQuery", () => ({
  useMediaQuery: (query: string) =>
    query.includes("1440px") ? media.isDesktop : media.isTabletOrWider,
}));
vi.mock("~/hooks/usePermissions", () => ({ usePermissions: () => ({ hasAccess: false }) }));
vi.mock("~/components/Navigation/useHasConfigurationIssues", () => ({
  useHasConfigurationIssues: () => false,
}));
vi.mock("~/components/Navigation/NavigationGlobalSearchWrapper", () => ({
  NavigationGlobalSearchWrapper: () => <div data-testid="global-search" />,
}));
vi.mock("~/components/Navigation/AccountMenu", () => ({ AccountMenu: () => null }));
vi.mock("~/modules/Notifications/components", () => ({ NotificationsBell: () => null }));
vi.mock("~/modules/SelfOnboarding/SelfOnboardingContent", () => ({
  default: () => <input aria-label="Help search" />,
}));

const renderTopBar = () =>
  renderWith().render(
    <MemoryRouter>
      <TopBar />
    </MemoryRouter>,
  );

describe("TopBar", () => {
  afterEach(() => {
    media.isDesktop = true;
    media.isTabletOrWider = true;
    useNavigationStore.setState({ isMobileNavOpen: false });
    useBreadcrumbsStore.setState({ breadcrumbs: [], backHeader: null });
    document.title = "";
  });

  it("shows the page breadcrumbs when a page sets them", () => {
    useBreadcrumbsStore.setState({
      breadcrumbs: [
        { title: "Users", href: "/admin/users" },
        { title: "User details", href: "/admin/users/1" },
      ],
    });
    renderTopBar();

    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
    expect(screen.getByText("User details")).toHaveAttribute("aria-current", "page");
    expect(screen.getByTestId("global-search")).toBeInTheDocument();
  });

  it("falls back to the page name from the document title", async () => {
    document.title = "Dashboard – Acme";
    renderTopBar();

    expect(await screen.findByText("Dashboard")).toHaveAttribute("aria-current", "page");
  });

  it("opens help from the help menu and restores focus to the menu button after closing it", async () => {
    const user = userEvent.setup();
    renderTopBar();
    const trigger = screen.getByRole("button", { name: "Help" });

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Help & tutorials" }));

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await screen.findByRole("textbox", { name: "Help search" });
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
    expect(document.body.style.pointerEvents).not.toBe("none");
  });

  it("is the only header below the 2xl breakpoint: it opens the menu drawer", async () => {
    const user = userEvent.setup();
    media.isDesktop = false;
    media.isTabletOrWider = false;
    renderTopBar();

    const menuButton = screen.getByRole("button", { name: "Menu" });

    expect(screen.queryByRole("button", { name: "Help" })).not.toBeInTheDocument();
    expect(menuButton).toHaveAttribute("aria-expanded", "false");

    await user.click(menuButton);

    expect(useNavigationStore.getState().isMobileNavOpen).toBe(true);
  });

  it("keeps help and the account menu next to the menu button on tablets", () => {
    media.isDesktop = false;
    renderTopBar();

    expect(screen.getByRole("button", { name: "Menu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Help" })).toBeInTheDocument();
  });

  describe("with a back header (lesson pages)", () => {
    const backHeader = {
      href: "/course/course-1?tab=toc",
      backLabel: "Back to course contents",
      kicker: "Course",
      title: "How to bring AI into L&D to build engagement and win back time",
    };

    it("shows the back button, kicker and course title instead of the breadcrumbs", () => {
      useBreadcrumbsStore.setState({
        breadcrumbs: [{ title: "Courses", href: "/courses" }],
        backHeader,
      });
      renderTopBar();

      expect(screen.getByRole("link", { name: "Back to course contents" })).toHaveAttribute(
        "href",
        "/course/course-1?tab=toc",
      );
      expect(screen.getByText("Course")).toBeInTheDocument();
      expect(screen.getByText(backHeader.title)).toHaveAttribute("title", backHeader.title);
      expect(screen.queryByRole("link", { name: "Courses" })).not.toBeInTheDocument();
      expect(screen.queryByTestId("global-search")).not.toBeInTheDocument();
    });

    it("hides the menu button below the 2xl breakpoint", () => {
      media.isDesktop = false;
      media.isTabletOrWider = false;
      useBreadcrumbsStore.setState({ backHeader });
      renderTopBar();

      expect(screen.queryByRole("button", { name: "Menu" })).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Back to course contents" })).toBeInTheDocument();
    });
  });
});
