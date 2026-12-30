import { createRemixStub } from "@remix-run/testing";
import { screen } from "@testing-library/react";
import { UserRound } from "lucide-react";
import { expect, it } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";
import { SETTINGS_TABS } from "../constants";

import { SettingsNavigationTabs } from "./SettingsNavigationTabs";

const LoadingContent = () => {
  throw new Promise(() => {});
};

it("keeps the settings menu visible while the tab content is loading", async () => {
  const RemixStub = createRemixStub([
    {
      path: "/",
      Component: () => (
        <SettingsNavigationTabs
          tabs={[
            {
              value: SETTINGS_TABS.ACCOUNT,
              label: "Account",
              icon: UserRound,
              tabTestId: SETTINGS_PAGE_HANDLES.ACCOUNT_TAB,
              contentTestId: SETTINGS_PAGE_HANDLES.ACCOUNT_CONTENT,
              content: <LoadingContent />,
            },
          ]}
        />
      ),
    },
  ]);
  renderWith().render(<RemixStub />);

  expect(await screen.findByTestId(SETTINGS_PAGE_HANDLES.ACCOUNT_TAB)).toBeVisible();
});
