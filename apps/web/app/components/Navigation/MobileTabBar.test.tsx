import { createRemixStub } from "@remix-run/testing";
import { PERMISSIONS } from "@repo/shared";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NAVIGATION_HANDLES } from "../../../e2e/data/navigation/handles";

import { MobileTabBar } from "./MobileTabBar";

import type { PermissionKey } from "~/common/permissions/permission.utils";

const state = vi.hoisted(() => ({
  permissions: [] as PermissionKey[],
  isSupportMode: false,
  unreadCount: 0,
}));

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("~/api/queries", () => ({
  useCurrentUser: () => ({ data: { id: "user-1", isSupportMode: state.isSupportMode } }),
}));
vi.mock("~/api/queries/useUnreadAnnouncementsCount", () => ({
  useUnreadAnnouncementsCount: () => ({ data: { unreadCount: state.unreadCount } }),
}));
vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasAccess: true, permissions: state.permissions }),
}));
vi.mock("~/modules/Admin/Admin.layout", () => ({ shouldHideTopbarAndSidebar: () => false }));

const ALL_TAB_PERMISSIONS: PermissionKey[] = [
  PERMISSIONS.DASHBOARD_READ,
  PERMISSIONS.COURSE_READ,
  PERMISSIONS.ANNOUNCEMENT_READ,
];

const renderTabBar = () => {
  const RemixStub = createRemixStub([{ path: "/dashboard", Component: MobileTabBar }]);

  return render(<RemixStub initialEntries={["/dashboard"]} />);
};

beforeEach(() => {
  state.permissions = ALL_TAB_PERMISSIONS;
  state.isSupportMode = false;
  state.unreadCount = 0;
});

describe("MobileTabBar", () => {
  it("links the five main destinations and marks the current page", async () => {
    renderTabBar();

    const tabBar = await screen.findByTestId(NAVIGATION_HANDLES.TAB_BAR);
    const labels = Array.from(tabBar.querySelectorAll("a")).map((link) => link.textContent);

    expect(labels).toEqual([
      "navigationSideBar.dashboardShort",
      "navigationSideBar.courses",
      "navigationSideBar.aiAssistant",
      "navigationSideBar.alerts",
      "navigationSideBar.profile",
    ]);
    expect(screen.getByTestId(NAVIGATION_HANDLES.TAB_BAR_DASHBOARD_LINK)).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByTestId(NAVIGATION_HANDLES.TAB_BAR_PROFILE_LINK)).toHaveAttribute(
      "href",
      "/profile/user-1",
    );
  });

  it("shows the unread alerts count", async () => {
    state.unreadCount = 120;

    renderTabBar();

    expect(await screen.findByTestId(NAVIGATION_HANDLES.TAB_BAR_ALERTS_BADGE)).toHaveTextContent(
      "99",
    );
  });

  it("leaves out destinations the user cannot open", async () => {
    state.permissions = [PERMISSIONS.COURSE_READ];
    state.isSupportMode = true;

    renderTabBar();

    await screen.findByTestId(NAVIGATION_HANDLES.TAB_BAR);

    expect(screen.queryByTestId(NAVIGATION_HANDLES.TAB_BAR_DASHBOARD_LINK)).not.toBeInTheDocument();
    expect(screen.queryByTestId(NAVIGATION_HANDLES.TAB_BAR_ALERTS_LINK)).not.toBeInTheDocument();
    expect(screen.queryByTestId(NAVIGATION_HANDLES.TAB_BAR_PROFILE_LINK)).not.toBeInTheDocument();
    expect(screen.getByTestId(NAVIGATION_HANDLES.TAB_BAR_COURSES_LINK)).toBeInTheDocument();
  });
});
