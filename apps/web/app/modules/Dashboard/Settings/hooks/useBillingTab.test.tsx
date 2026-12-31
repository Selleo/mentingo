import { PERMISSIONS } from "@repo/shared";
import { renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { useBillingTab } from "./useBillingTab";

const useTenantSubscription = vi.hoisted(() => vi.fn());
const page = vi.hoisted(() => ({ permissions: [] as string[], search: "" }));

vi.mock("~/api/queries/admin/useTenantSubscription", () => ({ useTenantSubscription }));
vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: () => ({ permissions: page.permissions }),
}));
vi.mock("@remix-run/react", () => ({
  useSearchParams: () => [new URLSearchParams(page.search)],
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../components/billing/BillingTabContent", () => ({ BillingTabContent: () => null }));

beforeEach(() => {
  page.permissions = [PERMISSIONS.SUBSCRIPTION_MANAGE];
  page.search = "";
  useTenantSubscription.mockReturnValue({ data: {}, isLoading: false, isError: false });
});

const countTabs = () => renderHook(() => useBillingTab()).result.current.billingTabs.length;

it("shows billing to an organization that manages its subscription here", () => {
  expect(countTabs()).toBe(1);
});

it("hides billing from an organization billed by hand", () => {
  page.search = "?tab=billing";
  useTenantSubscription.mockReturnValue({ data: null, isLoading: false, isError: false });

  expect(countTabs()).toBe(0);
});

it("hides billing, and asks for nothing, without the permission", () => {
  page.permissions = [PERMISSIONS.SETTINGS_MANAGE];

  expect(countTabs()).toBe(0);
  expect(useTenantSubscription).toHaveBeenLastCalledWith({ enabled: false });
});

it.each([
  {
    description: "shows the failure to someone who opened billing",
    search: "?tab=billing",
    tabs: 1,
  },
  {
    description: "hides billing from everyone else when it cannot be checked",
    search: "",
    tabs: 0,
  },
])("$description", ({ search, tabs }) => {
  page.search = search;
  useTenantSubscription.mockReturnValue({ data: undefined, isLoading: false, isError: true });

  expect(countTabs()).toBe(tabs);
});
