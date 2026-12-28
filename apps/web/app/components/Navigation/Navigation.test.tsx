import { matchesRequirement, PERMISSIONS, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCompetenciesConfiguration } from "~/api/queries/useCompetenciesConfiguration";
import { usePhishingConfiguration } from "~/api/queries/usePhishingConfiguration";

import { MobileMenuToggle } from "./MobileMenuToggle";
import { Navigation } from "./Navigation";
import { useNavigationStore } from "./stores/navigationStore";

import type { Dispatch, SetStateAction } from "react";
import type { PermissionKey } from "~/common/permissions/permission.utils";
import type { LeafMenuItem } from "~/config/navigationConfig";

const state = vi.hoisted(() => ({ permissions: [] as PermissionKey[], roleSlugs: [] as string[] }));

vi.mock("@remix-run/react", () => ({ useLocation: () => ({ pathname: "/dashboard" }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("~/api/queries", () => ({
  useCurrentUser: () => ({ data: { id: "user", roleSlugs: state.roleSlugs } }),
}));
vi.mock("~/api/queries/admin/useConfigurationState", () => ({
  useConfigurationState: () => ({}),
}));
vi.mock("~/api/queries/useGlobalSettings", () => ({ useGlobalSettings: () => ({}) }));
vi.mock("~/api/queries/useLearningPaths", () => ({ useLearningPaths: () => ({}) }));
vi.mock("~/api/queries/useStripeConfigured", () => ({ useStripeConfigured: () => ({}) }));
vi.mock("~/api/queries/usePhishingConfiguration", () => ({
  usePhishingConfiguration: vi.fn(() => ({ data: { enabled: false }, isError: false })),
}));
vi.mock("~/api/queries/useCompetenciesConfiguration", () => ({
  useCompetenciesConfiguration: vi.fn(),
}));
vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasAccess: false, permissions: state.permissions }),
}));
vi.mock("~/modules/Admin/Admin.layout", () => ({ shouldHideTopbarAndSidebar: () => false }));
vi.mock("~/modules/Dashboard/Settings/Language/LanguageStore", () => ({
  useLanguageStore: () => "en",
}));
vi.mock("~/components/Icon", () => ({ Icon: () => null }));
vi.mock("./NavigationHeader", () => ({ NavigationHeader: () => null }));
vi.mock("./NavigationAiMentorCard", () => ({ NavigationAiMentorCard: () => null }));
vi.mock("./NavigationFooter", () => ({ NavigationFooter: () => null }));
vi.mock("./NavigationGlobalSearchWrapper", () => ({
  NavigationGlobalSearchWrapper: () => <div data-testid="global-search" />,
}));
vi.mock("./NavigationMenu", () => ({
  NavigationMenu: ({
    menuItems,
    permissions,
    setIsMobileNavOpen,
    isExpandable,
    expandableLabel,
    showNavigationLabels,
    isSidebarCollapsed,
  }: {
    menuItems: LeafMenuItem[];
    permissions: PermissionKey[];
    setIsMobileNavOpen: Dispatch<SetStateAction<boolean>>;
    isExpandable?: boolean;
    expandableLabel?: string;
    showNavigationLabels: boolean;
    isSidebarCollapsed: boolean;
  }) => (
    <section
      data-testid={`navigation-menu-${expandableLabel}`}
      data-expandable={Boolean(isExpandable)}
      data-labels={showNavigationLabels}
      data-collapsed={isSidebarCollapsed}
    >
      {isExpandable && <span>{expandableLabel}</span>}
      {menuItems
        .filter((item) => matchesRequirement(permissions, item.accessRequirement))
        .map((item) => (
          <a
            key={item.link}
            href={item.link}
            onClick={(event) => {
              event.preventDefault();
              setIsMobileNavOpen(false);
            }}
          >
            {item.label}
          </a>
        ))}
    </section>
  ),
}));

beforeEach(() => {
  vi.mocked(useCompetenciesConfiguration).mockReturnValue({
    data: { enabled: false },
    isError: false,
  } as ReturnType<typeof useCompetenciesConfiguration>);
});

describe("Phishing navigation availability", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.permissions = [PERMISSIONS.PHISHING_MANAGE];
    state.roleSlugs = [];
  });

  it.each([
    [
      "missing connection settings or disabled capability",
      { data: { enabled: false }, isError: false },
    ],
    ["configuration still loading", { data: undefined, isError: false }],
    [
      "configuration request failed with previously enabled data",
      { data: { enabled: true }, isError: true },
    ],
  ])("hides phishing when %s", (_name, configuration) => {
    vi.mocked(usePhishingConfiguration).mockReturnValue(
      configuration as ReturnType<typeof usePhishingConfiguration>,
    );

    render(<Navigation />);

    expect(screen.queryByRole("link", { name: "phishing.title" })).not.toBeInTheDocument();
  });

  it.each([PERMISSIONS.PHISHING_MANAGE, PERMISSIONS.PHISHING_REPORT_READ])(
    "shows enabled phishing for users with %s",
    (permission) => {
      state.permissions = [permission];
      vi.mocked(usePhishingConfiguration).mockReturnValue({
        data: { enabled: true },
        isError: false,
      } as ReturnType<typeof usePhishingConfiguration>);

      render(<Navigation />);

      expect(screen.getByRole("link", { name: "phishing.title" })).toHaveAttribute(
        "href",
        "/phishing",
      );
      expect(usePhishingConfiguration).toHaveBeenCalledWith(true);
    },
  );

  it("does not request configuration or show phishing without permission", () => {
    state.permissions = [];
    vi.mocked(usePhishingConfiguration).mockReturnValue({
      data: { enabled: true },
      isError: false,
    } as ReturnType<typeof usePhishingConfiguration>);

    render(<Navigation />);

    expect(usePhishingConfiguration).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("link", { name: "phishing.title" })).not.toBeInTheDocument();
  });
});

describe("Assistant navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usePhishingConfiguration).mockReturnValue({
      data: { enabled: false },
      isError: false,
    } as ReturnType<typeof usePhishingConfiguration>);
  });

  const personas = [
    {
      name: "student",
      roles: [SYSTEM_ROLE_SLUGS.STUDENT],
      permissions: [PERMISSIONS.COURSE_READ],
    },
    {
      name: "content creator",
      roles: [SYSTEM_ROLE_SLUGS.CONTENT_CREATOR],
      permissions: [PERMISSIONS.COURSE_CREATE],
    },
    {
      name: "admin",
      roles: [SYSTEM_ROLE_SLUGS.ADMIN],
      permissions: [PERMISSIONS.AI_THREAD_READ],
    },
    {
      name: "admin without conversation oversight",
      roles: [SYSTEM_ROLE_SLUGS.ADMIN],
      permissions: [],
    },
    {
      name: "custom authorized reviewer",
      roles: ["custom-reviewer"],
      permissions: [PERMISSIONS.AI_THREAD_READ],
    },
    {
      name: "multi-role admin and student",
      roles: [SYSTEM_ROLE_SLUGS.ADMIN, SYSTEM_ROLE_SLUGS.STUDENT],
      permissions: [PERMISSIONS.AI_THREAD_READ],
    },
  ];
  const viewports = [
    { mode: "mobile", width: 390, collapsed: false, labels: true },
    { mode: "desktop", width: 1600, collapsed: false, labels: true },
    { mode: "collapsed desktop", width: 1600, collapsed: true, labels: false },
  ];

  it.each(
    personas.flatMap((persona) => viewports.map((viewport) => ({ ...persona, ...viewport }))),
  )(
    "preserves native $mode navigation for $name",
    ({ roles, permissions, width, collapsed, labels }) => {
      state.roleSlugs = roles;
      state.permissions = permissions;
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: width,
      });
      useNavigationStore.setState({ isSidebarCollapsed: collapsed });
      render(<Navigation />);
      expect(screen.getByRole("link", { name: "navigationSideBar.aiAssistant" })).toHaveAttribute(
        "href",
        "/assistant",
      );
      const mainMenu = screen.getByTestId("navigation-menu-navigationSideBar.courses");
      expect(mainMenu).toHaveAttribute("data-expandable", "false");
      expect(mainMenu).toHaveAttribute("data-labels", String(labels));
      expect(mainMenu).toHaveAttribute("data-collapsed", String(collapsed));
      expect(
        within(mainMenu).getByRole("link", { name: "navigationSideBar.aiAssistant" }),
      ).toBeInTheDocument();
      expect(
        screen
          .getAllByRole("link")
          .some((link) => link.getAttribute("href") === "/admin/ai-conversations"),
      ).toBe(false);
    },
  );
});

describe("global search mounting", () => {
  beforeEach(() => {
    vi.mocked(usePhishingConfiguration).mockReturnValue({
      data: { enabled: false },
      isError: false,
    } as ReturnType<typeof usePhishingConfiguration>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("leaves the search to the top bar at every breakpoint", () => {
    for (const width of [1024, 1440]) {
      vi.spyOn(window, "innerWidth", "get").mockReturnValue(width);

      const { unmount } = render(<Navigation />);

      expect(screen.queryByTestId("global-search")).not.toBeInTheDocument();
      unmount();
    }
  });
});

describe("sidebar collapse toggle", () => {
  beforeEach(() => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1440);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("names the toggle after the action it performs", async () => {
    useNavigationStore.setState({ isSidebarCollapsed: false });

    render(<Navigation />);

    const toggle = await screen.findByRole("button", {
      name: "navigationSideBar.collapseMenu",
    });

    fireEvent.click(toggle);

    expect(
      screen.getByRole("button", { name: "navigationSideBar.ariaLabels.expandSidebar" }),
    ).toBeInTheDocument();
  });

  it("exposes the sidebar state with aria-expanded and keeps the nav focusable", async () => {
    useNavigationStore.setState({ isSidebarCollapsed: true });

    render(<Navigation />);

    const toggle = await screen.findByRole("button", {
      name: "navigationSideBar.ariaLabels.expandSidebar",
    });

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("navigation")).not.toHaveAttribute("inert");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("offers to expand a collapsed sidebar and to collapse it again after expanding", async () => {
    useNavigationStore.setState({ isSidebarCollapsed: true });

    render(<Navigation />);

    const toggle = await screen.findByRole("button", {
      name: "navigationSideBar.ariaLabels.expandSidebar",
    });

    fireEvent.click(toggle);

    expect(
      screen.getByRole("button", { name: "navigationSideBar.collapseMenu" }),
    ).toBeInTheDocument();
  });
});

// Below 2xl the menu toggle lives in the top bar; render it next to the drawer as the app does.
const renderWithMenuToggle = (extra?: JSX.Element) =>
  render(
    <>
      <MobileMenuToggle />
      <Navigation />
      {extra}
    </>,
  );

const getDrawer = () => screen.getByRole("navigation", { hidden: true }).closest("aside");

describe("mobile menu below the 2xl breakpoint", () => {
  beforeEach(() => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1366);
    state.permissions = [];
    state.roleSlugs = [SYSTEM_ROLE_SLUGS.STUDENT];
    useNavigationStore.setState({ isMobileNavOpen: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the closed drawer out of the focus order and opens it for keyboard users", () => {
    renderWithMenuToggle();

    expect(getDrawer()).toHaveAttribute("inert");

    fireEvent.click(screen.getByRole("button", { name: "navigationSideBar.menu" }));

    expect(getDrawer()).not.toHaveAttribute("inert");
  });

  it("closes the drawer with Escape", () => {
    renderWithMenuToggle();

    fireEvent.click(screen.getByRole("button", { name: "navigationSideBar.menu" }));
    fireEvent.keyDown(document, { key: "Escape" });

    expect(getDrawer()).toHaveAttribute("inert");
  });

  it("returns focus to the menu button when choosing an item closes the menu", () => {
    renderWithMenuToggle();
    const menuButton = screen.getByRole("button", { name: "navigationSideBar.menu" });

    fireEvent.click(menuButton);
    const item = screen.getAllByRole("link")[0];

    item.focus();
    fireEvent.click(item);

    expect(getDrawer()).toHaveAttribute("inert");
    expect(menuButton).toHaveFocus();
  });

  it("keeps the page content out of the Tab order while the drawer covers it", () => {
    renderWithMenuToggle(<main data-testid="content" />);
    const content = screen.getByTestId("content");

    expect(content).not.toHaveAttribute("inert");

    fireEvent.click(screen.getByRole("button", { name: "navigationSideBar.menu" }));

    expect(content).toHaveAttribute("inert");

    fireEvent.click(screen.getByRole("button", { name: "navigationSideBar.menu" }));

    expect(content).not.toHaveAttribute("inert");
  });

  it("leaves focus alone when another surface took it before the menu closed", () => {
    renderWithMenuToggle(<button type="button">helpdesk</button>);
    const menuButton = screen.getByRole("button", { name: "navigationSideBar.menu" });

    fireEvent.click(menuButton);
    const helpdesk = screen.getByRole("button", { name: "helpdesk" });

    helpdesk.focus();
    fireEvent.click(menuButton);

    expect(helpdesk).toHaveFocus();
  });

  it("does not move focus to the hidden toggle when resizing to desktop closes the menu", () => {
    renderWithMenuToggle();
    const menuButton = screen.getByRole("button", { name: "navigationSideBar.menu" });

    fireEvent.click(menuButton);
    const item = screen.getAllByRole("link")[0];

    item.focus();
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1500);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });

    expect(getDrawer()).not.toHaveAttribute("inert");
    expect(menuButton).not.toHaveFocus();
    expect(item).toHaveFocus();
  });
});

describe("people entry", () => {
  beforeEach(() => {
    state.roleSlugs = [];
  });

  it.each([
    { permissions: [PERMISSIONS.USER_MANAGE, PERMISSIONS.GROUP_MANAGE], href: "/admin/users" },
    { permissions: [PERMISSIONS.USER_MANAGE], href: "/admin/users" },
    { permissions: [PERMISSIONS.GROUP_MANAGE], href: "/admin/groups" },
  ])("joins users and groups and opens $href", ({ permissions, href }) => {
    state.permissions = permissions;
    render(<Navigation />);

    expect(screen.getByRole("link", { name: "navigationSideBar.usersAndGroups" })).toHaveAttribute(
      "href",
      href,
    );
    expect(
      screen.queryByRole("link", { name: "navigationSideBar.groups" }),
    ).not.toBeInTheDocument();
  });

  it("is hidden without user or group management", () => {
    state.permissions = [PERMISSIONS.COURSE_READ];
    render(<Navigation />);

    expect(
      screen.queryByRole("link", { name: "navigationSideBar.usersAndGroups" }),
    ).not.toBeInTheDocument();
  });
});
