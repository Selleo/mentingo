import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CreatorControls } from "./CreatorControls";
import { LiveCreatorContext } from "./liveCreatorContext";

import type { LiveCreatorSnapshot } from "./liveCreator.types";

const send = vi.hoisted(() => vi.fn());
vi.mock("~/api/mutations/liveCreators/useCreatorCommand", () => ({
  useCreatorCommand: () => ({ mutate: send, isPending: false }),
}));
vi.mock("~/api/queries/liveCreators/useCreatorSources", () => ({
  useCreatorSources: () => ({ data: [], isPending: false, isError: false }),
}));
vi.mock("~/api/queries/useCompetencyOptions", () => ({
  useCompetencyOptions: () => ({ data: undefined }),
}));
vi.mock("~/api/queries", () => ({
  useCurrentUserSuspense: () => ({ data: { firstName: "Test", lastName: "User" } }),
}));

const initial: LiveCreatorSnapshot = {
  sessionId: "session",
  actorId: "actor",
  domain: "competencies",
  revision: 0,
  sequence: 0,
  status: "idle",
  brief: "Create a lead profile",
  items: [],
  turns: [],
};
function Harness({ start = initial }: { start?: LiveCreatorSnapshot }) {
  const [snapshot, setSnapshot] = useState(start);
  send.mockImplementation((input, callbacks) => {
    if (input.type === "generate")
      setSnapshot({
        ...snapshot,
        revision: 1,
        sequence: 1,
        status: "generating",
        turns: [...snapshot.turns, { id: "user", role: "user", text: input.text }],
      });
    if (input.type === "stop")
      setSnapshot({ ...snapshot, revision: 2, sequence: 2, status: "idle" });
    callbacks.onSuccess();
  });
  return (
    <MemoryRouter>
      <LiveCreatorContext.Provider
        value={{ snapshot, edit: vi.fn(), editing: false, editFailed: false }}
      >
        <CreatorControls />
      </LiveCreatorContext.Provider>
    </MemoryRouter>
  );
}

it("minimizes the course conversation after sending, preserves typed follow-up and hands control back to the native editor", async () => {
  renderWith({ withQuery: true }).render(<Harness />);
  expect(await screen.findByTestId("live-creator-prompt")).toHaveValue(initial.brief);
  fireEvent.click(screen.getByTestId("live-creator-send"));
  const dock = await screen.findByTestId("live-creator-dock");
  fireEvent.change(within(dock).getByTestId("live-creator-dock-prompt"), {
    target: { value: "A draft from the small composer" },
  });
  expect(within(dock).getByTestId("live-creator-dock-send")).toBeDisabled();
  fireEvent.click(await within(dock).findByRole("button", { name: "Open creator conversation" }));
  expect(screen.getByText(initial.brief)).toBeVisible();
  expect(screen.getByTestId("live-creator-prompt")).toHaveValue("A draft from the small composer");
  fireEvent.change(screen.getByTestId("live-creator-prompt"), {
    target: { value: "A follow-up I am drafting" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Take control" }));
  await waitFor(() =>
    expect(send).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "stop", expectedRevision: 1 }),
      expect.any(Object),
    ),
  );
  fireEvent.click(
    await within(screen.getByTestId("live-creator-dock")).findByRole("button", {
      name: "Open creator conversation",
    }),
  );
  expect(screen.getByTestId("live-creator-prompt")).toHaveValue("A follow-up I am drafting");
});
it("translates a failed turn, keeps its original prompt and lets the author retry", async () => {
  renderWith({ withQuery: true }).render(
    <Harness
      start={{
        ...initial,
        status: "failed",
        turns: [
          { id: "user-first", role: "user", text: "Create a dock profile" },
          { id: "failed", role: "assistant", text: "creator_generation_failed" },
        ],
      }}
    />,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Your draft is available");
  expect(screen.queryByText("creator_generation_failed")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: "generate", text: "Create a dock profile" }),
    expect.any(Object),
  );
});
