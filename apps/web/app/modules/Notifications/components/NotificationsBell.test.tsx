import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NOTIFICATIONS_HANDLES } from "../handles";

import { NotificationsBell } from "./NotificationsBell";

const state = vi.hoisted(() => ({ unreadCount: 0 }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) =>
      options?.count === undefined ? key : `${key}:${options.count}`,
  }),
}));
vi.mock("~/api/queries/useUnreadAnnouncementsCount", () => ({
  useUnreadAnnouncementsCount: () => ({ data: { unreadCount: state.unreadCount } }),
}));
vi.mock("./NotificationsPopover", () => ({ NotificationsPopover: () => null }));

describe("NotificationsBell", () => {
  beforeEach(() => {
    state.unreadCount = 0;
  });

  it("shows no badge when everything is read", () => {
    render(<NotificationsBell />);

    expect(screen.getByTestId(NOTIFICATIONS_HANDLES.TRIGGER)).toHaveAccessibleName(
      "navigationSideBar.notifications",
    );
    expect(screen.queryByTestId(NOTIFICATIONS_HANDLES.UNREAD_BADGE)).not.toBeInTheDocument();
  });

  it("names the unread count and caps the badge at 99", () => {
    state.unreadCount = 120;
    render(<NotificationsBell />);

    expect(screen.getByTestId(NOTIFICATIONS_HANDLES.TRIGGER)).toHaveAccessibleName(
      "topBar.notificationsUnread:120",
    );
    expect(screen.getByTestId(NOTIFICATIONS_HANDLES.UNREAD_BADGE)).toHaveTextContent("99");
  });
});
