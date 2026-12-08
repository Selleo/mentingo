import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { BrowserRouter, MemoryRouter } from "react-router-dom";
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
function Harness({
  start = initial,
  handoff = false,
}: {
  start?: LiveCreatorSnapshot;
  handoff?: boolean;
}) {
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
  const Router = handoff ? BrowserRouter : MemoryRouter;
  return (
    <Router>
      <LiveCreatorContext.Provider
        value={{ snapshot, edit: vi.fn(), editing: false, editFailed: false }}
      >
        <CreatorControls />
      </LiveCreatorContext.Provider>
    </Router>
  );
}

it("minimizes the course conversation after sending, preserves typed follow-up and hands control back to the native editor", async () => {
  renderWith({ withQuery: true }).render(<Harness />);
  expect(await screen.findByTestId("live-creator-prompt")).toHaveValue(initial.brief);
  expect(screen.queryByText("Private draft saved")).not.toBeInTheDocument();
  fireEvent.click(screen.getByTestId("live-creator-send"));
  const dock = await screen.findByTestId("live-creator-dock");
  fireEvent.change(within(dock).getByTestId("live-creator-dock-prompt"), {
    target: { value: "A draft from the small composer" },
  });
  expect(within(dock).getByTestId("live-creator-dock-send")).toHaveAccessibleName("Stop");
  fireEvent.click(await within(dock).findByRole("button", { name: "Open creator conversation" }));
  expect(screen.getByText(initial.brief)).toBeVisible();
  expect(screen.getByTestId("live-creator-prompt")).toHaveValue("A draft from the small composer");
  fireEvent.change(screen.getByTestId("live-creator-prompt"), {
    target: { value: "A follow-up I am drafting" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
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
it("enables public research without separate inputs and sends the inline link in the prompt", async () => {
  renderWith({ withQuery: true }).render(<Harness />);
  const instruction = "Create a lead profile using https://example.org/framework";
  fireEvent.change(await screen.findByTestId("live-creator-prompt"), {
    target: { value: instruction },
  });
  fireEvent.click(screen.getByTestId("live-creator-tools"));
  const toggle = await screen.findByRole("button", { name: "Web search" });
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-pressed", "true");
  expect(screen.getAllByRole("button", { name: "Web search" })).toHaveLength(1);
  expect(screen.queryByText("Public research topic (sent to search)")).not.toBeInTheDocument();
  expect(screen.queryByText("Public URLs (optional)")).not.toBeInTheDocument();
  fireEvent.click(screen.getByTestId("live-creator-send"));
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({
      type: "generate",
      text: instruction,
      research: { query: "", urls: [] },
    }),
    expect.any(Object),
  );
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

it("restores the original assistant exchange before private automation edits without duplicating the brief", async () => {
  const start: LiveCreatorSnapshot = {
    ...initial,
    domain: "automations",
    handoffHistory: [
      { role: "user", text: "Send a welcome email" },
      { role: "assistant", text: "I will open the automation editor" },
    ],
  };
  const { unmount } = renderWith({ withQuery: true }).render(<Harness start={start} />);
  const history = await screen.findByTestId("creator-handoff-history");
  expect(within(history).queryByRole("heading")).toBeNull();
  expect(within(history).getByText("Send a welcome email")).toBeVisible();
  expect(within(history).getByText("I will open the automation editor")).toBeVisible();
  expect(within(history).queryByText(start.brief)).toBeNull();
  unmount();
  renderWith({ withQuery: true }).render(
    <Harness
      start={{ ...start, turns: [{ id: "edit", role: "user", text: "Use a shorter subject" }] }}
    />,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Open creator conversation" }));
  expect(await screen.findByTestId("creator-handoff-history")).toBeVisible();
  expect(screen.getByText("Use a shorter subject")).toBeVisible();
});

it("keeps a direct creator entry free of assistant history", async () => {
  renderWith({ withQuery: true }).render(<Harness />);
  expect(await screen.findByTestId("live-creator-prompt")).toBeVisible();
  expect(screen.queryByTestId("creator-handoff-history")).toBeNull();
  expect(screen.queryByRole("tab")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Changes/ })).toBeNull();
});

it("consumes attachment focus on the first handoff and preserves the other route state and prompt", async () => {
  const previous = window.history.state;
  const entry = { key: "assistant-nav", idx: 3, usr: { sourceFocus: true, origin: "assistant" } };
  window.history.replaceState(entry, "");
  try {
    const { unmount } = renderWith({ withQuery: true }).render(<Harness handoff />);
    expect(await screen.findByLabelText(/^Attach files/)).toBeVisible();
    expect(screen.getByTestId("live-creator-prompt")).toHaveValue(initial.brief);
    expect(window.history.state).toEqual({ ...entry, usr: { origin: "assistant" } });
    unmount();
    renderWith({ withQuery: true }).render(<Harness handoff />);
    expect(await screen.findByTestId("live-creator-prompt")).toBeVisible();
    expect(screen.queryByLabelText(/^Attach files/)).toBeNull();
  } finally {
    window.history.replaceState(previous, "");
  }
});

it.each([
  { kind: "question", text: "Which supported condition should I use?" },
  { kind: "message", text: "Your workflow draft is ready." },
] as const)(
  "reopens the minimized conversation for a new $kind and preserves typed text",
  async ({ kind, text }) => {
    function IncomingReply() {
      const [snapshot, setSnapshot] = useState<LiveCreatorSnapshot>({
        ...initial,
        status: "generating",
        turns: [{ id: "sent", role: "user", text: "Use a group condition" }],
      });
      return (
        <MemoryRouter>
          <button
            onClick={() =>
              setSnapshot({
                ...snapshot,
                status: "idle",
                turns: [
                  ...snapshot.turns,
                  {
                    id: "reply",
                    role: "assistant",
                    kind,
                    text,
                  },
                ],
              })
            }
          >
            Receive reply
          </button>
          <LiveCreatorContext.Provider
            value={{ snapshot, edit: vi.fn(), editing: false, editFailed: false }}
          >
            <CreatorControls />
          </LiveCreatorContext.Provider>
        </MemoryRouter>
      );
    }
    renderWith({ withQuery: true }).render(<IncomingReply />);
    fireEvent.change(await screen.findByTestId("live-creator-dock-prompt"), {
      target: { value: "Keep my answer" },
    });
    fireEvent.click(screen.getByText("Receive reply"));
    expect(await screen.findByText(text)).toBeVisible();
    expect(screen.getByTestId("live-creator-prompt")).toHaveValue("Keep my answer");
    expect(screen.queryByTestId("live-creator-dock")).toBeNull();
  },
);
it("keeps an existing answer minimized when the author types in the dock", async () => {
  renderWith({ withQuery: true }).render(
    <Harness
      start={{
        ...initial,
        turns: [{ id: "previous", role: "assistant", text: "The draft is ready." }],
      }}
    />,
  );
  const composer = await screen.findByTestId("live-creator-dock-prompt");
  fireEvent.change(composer, { target: { value: "One more change" } });
  expect(composer).toHaveValue("One more change");
  expect(screen.queryByTestId("live-creator-conversation")).toBeNull();
});

it("opens a pending question on resume", async () => {
  renderWith({ withQuery: true }).render(
    <Harness
      start={{
        ...initial,
        turns: [
          {
            id: "asked",
            role: "assistant",
            kind: "question",
            text: "Which supported condition should I use?",
          },
        ],
      }}
    />,
  );
  expect(await screen.findByText("Which supported condition should I use?")).toBeVisible();
  expect(screen.queryByTestId("live-creator-dock")).toBeNull();
});
