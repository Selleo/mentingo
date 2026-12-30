import { PERMISSIONS } from "@repo/shared";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useNotificationSettingsAvailability } from "./useNotificationSettingsAvailability";

const { state } = vi.hoisted(() => ({
  state: {
    isSupportMode: false,
    permissions: [] as string[],
    globalSettings: {} as Record<string, boolean>,
    userSettings: {} as Record<string, unknown>,
  },
}));

vi.mock("~/api/queries", () => ({
  useCurrentUser: () => ({ data: { isSupportMode: state.isSupportMode } }),
}));
vi.mock("~/api/queries/useGlobalSettings", () => ({
  useGlobalSettings: () => ({ data: state.globalSettings }),
}));
vi.mock("~/api/queries/useUserSettings", () => ({
  useUserSettings: () => ({ data: state.userSettings }),
}));
vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: ({ required }: { required: string }) => ({
    hasAccess: state.permissions.includes(required),
  }),
}));

const LEARNER_SETTINGS = { language: "en" };
const ADMIN_SETTINGS = {
  ...LEARNER_SETTINGS,
  adminNewUserNotification: true,
  adminFinishedCourseNotification: true,
  adminOverdueCourseNotification: true,
};

describe("useNotificationSettingsAvailability", () => {
  beforeEach(() => {
    state.isSupportMode = false;
    state.permissions = [];
    state.globalSettings = {};
    state.userSettings = LEARNER_SETTINGS;
  });

  it.each([
    {
      description: "is unavailable without discussions or admin notifications",
      overrides: {},
      expected: false,
    },
    {
      description: "is unavailable when the forum is on but the user cannot read it",
      overrides: { globalSettings: { forumEnabled: true } },
      expected: false,
    },
    {
      description: "is available when the user can read the enabled forum",
      overrides: {
        globalSettings: { forumEnabled: true },
        permissions: [PERMISSIONS.FORUM_READ],
      },
      expected: true,
    },
    {
      description: "is available when the user can read enabled course discussions",
      overrides: {
        globalSettings: { courseDiscussionsEnabled: true },
        permissions: [PERMISSIONS.COURSE_DISCUSSION_READ],
      },
      expected: true,
    },
    {
      description: "is available for administrator notifications",
      overrides: { userSettings: ADMIN_SETTINGS },
      expected: true,
    },
    {
      description: "is unavailable in support mode",
      overrides: { userSettings: ADMIN_SETTINGS, isSupportMode: true },
      expected: false,
    },
  ])("$description", ({ overrides, expected }) => {
    Object.assign(state, overrides);

    const { result } = renderHook(() => useNotificationSettingsAvailability());

    expect(result.current.hasNotificationSettings).toBe(expected);
  });
});
