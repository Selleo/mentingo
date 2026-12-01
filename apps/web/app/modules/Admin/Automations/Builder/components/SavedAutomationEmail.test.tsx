import { PERMISSIONS } from "@repo/shared";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { SavedAutomationEmail } from "./SavedAutomationEmail";

import type { PermissionKey } from "@repo/shared";

const state = vi.hoisted(() => ({ permissions: [] as PermissionKey[], detail: vi.fn() }));
vi.mock("~/api/queries/useCurrentUser", () => ({
  useCurrentUser: () => ({ data: { permissions: state.permissions } }),
}));
vi.mock("~/api/queries/useEmailTemplate", () => ({ useEmailTemplate: state.detail }));
vi.mock("~/api/queries/useAutomationTemplates", () => ({
  useAutomationTemplates: () => ({
    data: [
      {
        reference: { type: "builtin", key: "password_recovery" },
        name: "Account recovery",
        placeholders: [],
      },
    ],
  }),
}));
vi.mock("~/api/queries/useGlobalSettings", () => ({ useGlobalSettings: () => ({}) }));
vi.mock("~/hooks/usePlatformLogo", () => ({ usePlatformLogo: () => ({}) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it("shows only the listed name when the current user lacks template management", () => {
  state.permissions = [];
  state.detail.mockReturnValue({ data: undefined });
  render(<SavedAutomationEmail reference={{ type: "builtin", key: "password_recovery" }} />);
  expect(state.detail).toHaveBeenLastCalledWith(undefined, undefined);
  expect(screen.getByText("Account recovery")).toBeVisible();
  expect(screen.queryByRole("link")).toBeNull();
});

it("opens the native template editor for builtin and custom references", () => {
  state.permissions = [PERMISSIONS.EMAIL_TEMPLATE_MANAGE];
  state.detail.mockReturnValue({
    data: {
      name: { en: "Account recovery" },
      subject: { en: "Choose your new password" },
      baseLanguage: "en",
      content: {},
      variables: [],
    },
  });
  const { rerender } = render(
    <SavedAutomationEmail reference={{ type: "builtin", key: "password_recovery" }} />,
  );
  expect(state.detail).toHaveBeenLastCalledWith(undefined, "password_recovery");
  expect(screen.getByText("Choose your new password")).toBeVisible();
  expect(screen.getByRole("link")).toHaveAttribute(
    "href",
    "/admin/email-templates/defaults/password_recovery",
  );
  rerender(<SavedAutomationEmail reference={{ type: "custom", id: "custom-record" }} />);
  expect(state.detail).toHaveBeenLastCalledWith("custom-record", undefined);
  expect(screen.getByRole("link")).toHaveAttribute("href", "/admin/email-templates/custom-record");
});
