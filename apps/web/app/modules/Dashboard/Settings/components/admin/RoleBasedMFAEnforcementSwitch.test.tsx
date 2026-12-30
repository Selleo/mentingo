import { createRemixStub } from "@remix-run/testing";
import { SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import RoleBasedMFAEnforcementSwitch from "./RoleBasedMFAEnforcementSwitch";

const settingsApi = vi.hoisted(() => ({ settingsControllerUpdateMfaEnforcedRoles: vi.fn() }));

vi.mock("~/api/api-client", () => ({ ApiClient: { api: settingsApi } }));

it("requires MFA for group managers without changing other roles", async () => {
  settingsApi.settingsControllerUpdateMfaEnforcedRoles.mockResolvedValue({ data: {} });
  const RemixStub = createRemixStub([
    {
      path: "/",
      Component: () => (
        <RoleBasedMFAEnforcementSwitch MFAEnforcedRoles={[SYSTEM_ROLE_SLUGS.ADMIN]} />
      ),
    },
  ]);
  renderWith({ withQuery: true }).render(<RemixStub />);

  await userEvent.click(
    await screen.findByTestId(SETTINGS_PAGE_HANDLES.mfaRoleSwitch(SYSTEM_ROLE_SLUGS.GROUP_MANAGER)),
  );
  await userEvent.click(screen.getByTestId(SETTINGS_PAGE_HANDLES.MFA_ENFORCEMENT_SAVE));

  await waitFor(() =>
    expect(settingsApi.settingsControllerUpdateMfaEnforcedRoles).toHaveBeenCalledWith({
      admin: true,
      group_manager: true,
      content_creator: false,
      trainer: false,
      reviewer: false,
      student: false,
    }),
  );
});
