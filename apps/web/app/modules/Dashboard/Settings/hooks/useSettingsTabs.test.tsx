import { SYSTEM_ROLE_PERMISSIONS, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SETTINGS_TABS } from "../constants";

import { useSettingsTabs } from "./useSettingsTabs";

const session = vi.hoisted(() => ({ permissions: [] as string[], isSupportMode: false }));

vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: ({ required }: { required?: string } = {}) => ({
    permissions: session.permissions,
    hasAccess: required !== undefined && session.permissions.includes(required),
  }),
}));
vi.mock("~/api/queries", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCurrentUser: () => ({ data: { isSupportMode: session.isSupportMode }, isLoading: false }),
}));
vi.mock("~/api/queries/useUserSettings", () => ({
  useUserSettings: () => ({ data: { language: "en" }, isLoading: false }),
}));
vi.mock("~/api/queries/useGlobalSettings", () => ({
  useGlobalSettings: () => ({ data: { forumEnabled: true }, isLoading: false }),
}));
vi.mock("~/api/queries/admin/useConfigurationState", () => ({
  useConfigurationState: () => ({ data: undefined }),
}));
vi.mock("~/api/queries/calendar/useGoogleCalendarConnection", () => ({
  useGoogleCalendarConnection: () => ({ data: undefined }),
}));
vi.mock("~/api/queries/calendar/useMicrosoftCalendarConnection", () => ({
  useMicrosoftCalendarConnection: () => ({ data: undefined }),
}));

const getTabValues = () =>
  renderHook(() => useSettingsTabs()).result.current.tabs.map(({ value }) => value);

const ORGANIZATION_TABS = [
  SETTINGS_TABS.ORGANIZATION,
  SETTINGS_TABS.LOGIN_METHODS,
  SETTINGS_TABS.PLATFORM_CUSTOMIZATION,
  SETTINGS_TABS.FEATURES,
];

describe("useSettingsTabs", () => {
  beforeEach(() => {
    session.isSupportMode = false;
    session.permissions = [...SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.ADMIN]];
  });

  it("shows administrators every tab in display order", () => {
    expect(getTabValues()).toEqual([
      SETTINGS_TABS.ACCOUNT,
      SETTINGS_TABS.NOTIFICATIONS,
      SETTINGS_TABS.SECURITY,
      ...ORGANIZATION_TABS,
      SETTINGS_TABS.INTEGRATIONS,
    ]);
  });

  it("shows learners only their personal tabs", () => {
    session.permissions = [...SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.STUDENT]];

    expect(getTabValues()).toEqual([
      SETTINGS_TABS.ACCOUNT,
      SETTINGS_TABS.NOTIFICATIONS,
      SETTINGS_TABS.SECURITY,
    ]);
  });

  it("shows only organization tabs in support mode", () => {
    session.isSupportMode = true;

    expect(getTabValues()).toEqual(ORGANIZATION_TABS);
  });
});
