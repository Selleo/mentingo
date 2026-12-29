import { createRemixStub } from "@remix-run/testing";
import { PERMISSIONS } from "@repo/shared";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { usePermissions } from "~/hooks/usePermissions";
import { renderWith } from "~/utils/testUtils";

import { ASSISTANT_HANDLES } from "../../../../e2e/data/assistant/handles";

import { AiViewSwitch } from "./AiViewSwitch";

import type { PermissionKey } from "@repo/shared";

vi.mock("~/hooks/usePermissions", () => ({ usePermissions: vi.fn() }));

const withPermissions = (permissions: PermissionKey[]) =>
  vi.mocked(usePermissions).mockReturnValue({ permissions } as ReturnType<typeof usePermissions>);

const renderSwitch = () => {
  const Page = createRemixStub([
    {
      path: "/assistant",
      Component: () => (
        <main>
          <AiViewSwitch active="chat" />
        </main>
      ),
    },
  ]);

  return renderWith().render(<Page initialEntries={["/assistant"]} />);
};

describe("AiViewSwitch", () => {
  beforeEach(() => vi.clearAllMocks());

  it("links the chat and all conversations for people who may review them", async () => {
    withPermissions([PERMISSIONS.AI_THREAD_READ]);
    renderSwitch();

    expect(await screen.findByTestId(ASSISTANT_HANDLES.viewOption("chat"))).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByTestId(ASSISTANT_HANDLES.viewOption("conversations"))).toHaveAttribute(
      "href",
      "/admin/ai-conversations",
    );
  });

  it("stays hidden for everyone else", async () => {
    withPermissions([]);
    renderSwitch();

    expect(await screen.findByRole("main")).toBeEmptyDOMElement();
    expect(screen.queryByTestId(ASSISTANT_HANDLES.viewOption("chat"))).not.toBeInTheDocument();
  });
});
