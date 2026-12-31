import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { BrowserRouter, MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CreatorAskButton } from "./CreatorAskButton";
import { CreatorControls } from "./CreatorControls";
import { CreatorViewContext } from "./creatorViewContext";
import { CreatorViewProvider } from "./CreatorViewProvider";
import { LiveCreatorContext } from "./liveCreatorContext";

import type { LiveCreatorSnapshot } from "./liveCreator.types";

const send = vi.hoisted(() => vi.fn());
vi.mock("~/api/mutations/liveCreators/useCreatorCommand", () => ({
  useCreatorCommand: () => ({ mutate: send, isPending: false }),
}));
vi.mock("~/api/queries/liveCreators/useCreatorSources", () => ({
  useCreatorSources: () => ({ data: [], isPending: false, isError: false }),
}));
const turnChanges = vi.hoisted(() => vi.fn());
vi.mock("~/api/queries/liveCreators/useCreatorTurnChanges", () => ({
  useCreatorTurnChanges: turnChanges,
}));
vi.mock("~/api/queries/useCompetencyOptions", () => ({
  useCompetencyOptions: () => ({ data: undefined }),
}));
vi.mock("~/api/queries", () => ({
  useCurrentUserSuspense: () => ({ data: { firstName: "Test", lastName: "User" } }),
}));

beforeEach(() => {
  turnChanges.mockReturnValue({ data: undefined, isError: false });
});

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
  entry,
}: {
  start?: LiveCreatorSnapshot;
  handoff?: boolean;
  entry?: { firstRequest: { about: { id: string; label: string }; text: string } };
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
    callbacks.onSuccess?.();
  });
  const Router = handoff ? BrowserRouter : MemoryRouter;
  const routerProps = handoff ? {} : { initialEntries: [{ pathname: "/", state: entry }] };
  return (
    <Router {...routerProps}>
      <LiveCreatorContext.Provider
        value={{ snapshot, edit: vi.fn(), editing: false, editFailed: false }}
      >
        <CreatorViewProvider snapshot={snapshot}>
          <CreatorControls />
        </CreatorViewProvider>
      </LiveCreatorContext.Provider>
    </Router>
  );
}

it("keeps one place to write while AI works, and stopping leaves the typed follow-up alone", async () => {
  renderWith({ withQuery: true }).render(<Harness />);
  const composer = await screen.findByTestId("live-creator-prompt");
  expect(composer).toHaveValue(initial.brief);
  fireEvent.click(screen.getByTestId("live-creator-send"));
  await waitFor(() => expect(composer).toHaveValue(""));
  fireEvent.change(composer, { target: { value: "A follow-up I am drafting" } });
  expect(screen.getByText(initial.brief)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: "stop", expectedRevision: 1 }),
    expect.any(Object),
  );
  expect(composer).toHaveValue("A follow-up I am drafting");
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
  expect(await screen.findByTestId("creator-handoff-history")).toBeVisible();
  expect(screen.getByText("Use a shorter subject")).toBeVisible();
});

it("keeps a direct creator entry free of assistant history", async () => {
  renderWith({ withQuery: true }).render(<Harness />);
  expect(await screen.findByTestId("live-creator-prompt")).toBeVisible();
  expect(screen.queryByTestId("creator-handoff-history")).toBeNull();
  expect(screen.queryByTestId("live-creator-review-actions")).toBeNull();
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
  "shows a new $kind in the conversation and preserves typed text",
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
            <CreatorViewProvider snapshot={snapshot}>
              <CreatorControls />
            </CreatorViewProvider>
          </LiveCreatorContext.Provider>
        </MemoryRouter>
      );
    }
    renderWith({ withQuery: true }).render(<IncomingReply />);
    fireEvent.change(await screen.findByTestId("live-creator-prompt"), {
      target: { value: "Keep my answer" },
    });
    fireEvent.click(screen.getByText("Receive reply"));
    expect(await screen.findByText(text)).toBeVisible();
    expect(screen.getByTestId("live-creator-prompt")).toHaveValue("Keep my answer");
  },
);
it("puts the conversation away and brings it back with the text the author typed", async () => {
  renderWith({ withQuery: true }).render(<Harness start={conversation} />);
  fireEvent.change(await screen.findByTestId("live-creator-prompt"), {
    target: { value: "One more change" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Hide the conversation" }));
  fireEvent.click(screen.getByRole("button", { name: "Open creator conversation" }));
  expect(screen.queryByRole("button", { name: "Open creator conversation" })).toBeNull();
  expect(screen.getByTestId("live-creator-prompt")).toHaveValue("One more change");
});

it("fills the composer from an example without sending it", async () => {
  renderWith({ withQuery: true }).render(<Harness start={{ ...initial, brief: "" }} />);
  const example = "Create a competency profile for a new team lead.";
  send.mockClear();
  fireEvent.click(await screen.findByRole("button", { name: example }));
  expect(screen.getByTestId("live-creator-prompt")).toHaveValue(example);
  expect(send).not.toHaveBeenCalled();
});

it("sends an instruction about the element the author chose in the draft", async () => {
  const items: LiveCreatorSnapshot["items"] = [
    { id: "lead", kind: "profile", value: { name: "Team lead" } },
  ];
  function Draft() {
    const snapshot = { ...initial, brief: "", items };
    return (
      <MemoryRouter>
        <LiveCreatorContext.Provider
          value={{ snapshot, edit: vi.fn(), editing: false, editFailed: false }}
        >
          <CreatorViewProvider snapshot={snapshot}>
            <CreatorControls />
            <CreatorAskButton id="lead" label="Team lead" />
          </CreatorViewProvider>
        </LiveCreatorContext.Provider>
      </MemoryRouter>
    );
  }
  send.mockReset();
  renderWith({ withQuery: true }).render(<Draft />);
  fireEvent.click(await screen.findByRole("button", { name: "Ask AI to change “Team lead”" }));
  fireEvent.click(await screen.findByText("Suggest missing competencies"));
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({ text: "About “Team lead”: Suggest missing competencies" }),
    expect.any(Object),
  );
});

it("keeps a request made on an element when it cannot be sent, next to the author's own text", async () => {
  const snapshot = {
    ...initial,
    brief: "",
    items: [{ id: "lead", kind: "profile" as const, value: { name: "Team lead" } }],
  };
  send.mockReset();
  send.mockImplementation((_input, callbacks) => callbacks.onError(new Error("offline")));
  renderWith({ withQuery: true }).render(
    <MemoryRouter>
      <LiveCreatorContext.Provider
        value={{ snapshot, edit: vi.fn(), editing: false, editFailed: false }}
      >
        <CreatorViewProvider snapshot={snapshot}>
          <CreatorControls />
          <CreatorAskButton id="lead" label="Team lead" />
        </CreatorViewProvider>
      </LiveCreatorContext.Provider>
    </MemoryRouter>,
  );
  const composer = await screen.findByTestId("live-creator-prompt");
  fireEvent.change(composer, { target: { value: "My notes" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask AI to change “Team lead”" }));
  const menu = within(await screen.findByTestId("live-creator-ask-menu"));
  fireEvent.change(menu.getByRole("combobox"), { target: { value: "Add mentoring" } });
  fireEvent.click(menu.getByRole("button", { name: "Send request" }));
  expect(composer).toHaveValue("My notes\n\nAdd mentoring");
  expect(screen.getByText("About: Team lead")).toBeVisible();
});

it("lists what AI changed under its answer, marking the element it is writing", async () => {
  const items = Array.from({ length: 8 }, (_, index) => ({
    id: `item-${index}`,
    kind: "competency" as const,
    value: { name: `Skill ${index}` },
  }));
  turnChanges.mockReturnValue({ data: { turns: [items.map(({ id }) => id)] }, isError: false });
  renderWith({ withQuery: true }).render(
    <Harness
      start={{
        ...initial,
        status: "generating",
        items,
        activeField: { itemId: "item-7", path: ["name"] },
        turns: [{ id: "sent", role: "user", text: "Add skills" }],
      }}
    />,
  );
  const list = within(await screen.findByTestId("live-creator-change-list"));
  expect(list.getByText("Skill 7").closest("button")).toHaveTextContent("AI is writing");
  expect(list.queryByText("Skill 6")).toBeNull();
  fireEvent.click(list.getByRole("button", { name: "Show all 8" }));
  expect(list.getByText("Skill 6")).toBeVisible();
  fireEvent.click(list.getByText("Skill 6"));
  // On small screens the conversation gives way to the element the author asked to see.
  expect(screen.getByRole("button", { name: "Open creator conversation" })).toBeVisible();
});

const conversation: LiveCreatorSnapshot = {
  ...initial,
  items: [
    { id: "lead", kind: "profile", value: { name: "Team Lead" } },
    { id: "talks", kind: "competency", value: { name: "Negotiation" } },
  ],
  turns: [
    { id: "first", role: "user", text: "Create a lead profile" },
    { id: "created", role: "assistant", text: "Profile created." },
    { id: "second", role: "user", text: "Edit something" },
    { id: "asked", role: "assistant", kind: "question", text: "What should change?" },
    { id: "third", role: "user", text: "Rename it" },
    { id: "renamed", role: "assistant", text: "Renamed." },
  ],
};

it("keeps changes under the reply that made them", async () => {
  turnChanges.mockReturnValue({
    data: { turns: [["lead", "talks"], [], ["lead"]] },
    isError: false,
  });
  renderWith({ withQuery: true }).render(<Harness start={conversation} />);
  const [created, renamed, ...others] = await screen.findAllByTestId("live-creator-change-list");
  expect(others).toHaveLength(0);
  const isBefore = (first: HTMLElement, second: HTMLElement) =>
    Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
  expect(isBefore(created, screen.getByText("Edit something"))).toBe(true);
  expect(isBefore(screen.getByText("Renamed."), renamed)).toBe(true);
  expect(within(created).getByText("Team Lead").closest("button")).toHaveTextContent("New");
  expect(within(renamed).getByText("Team Lead").closest("button")).toHaveTextContent("Changed");
});

it("still lists the draft once when its history cannot be read", async () => {
  turnChanges.mockReturnValue({ data: undefined, isError: true });
  renderWith({ withQuery: true }).render(<Harness start={conversation} />);
  expect(await screen.findAllByTestId("live-creator-change-list")).toHaveLength(1);
});

it("leads to what AI just changed when the request is done", async () => {
  function Finishing() {
    const [snapshot, setSnapshot] = useState<LiveCreatorSnapshot>({
      ...conversation,
      status: "generating",
    });
    const [lead, talks] = conversation.items;
    return (
      <MemoryRouter>
        <button
          onClick={() =>
            setSnapshot({
              ...conversation,
              sequence: 1,
              items: [lead, { ...talks, value: { name: "Talks" } }],
            })
          }
        >
          Finish
        </button>
        <LiveCreatorContext.Provider
          value={{ snapshot, edit: vi.fn(), editing: false, editFailed: false }}
        >
          <CreatorViewProvider snapshot={snapshot}>
            <CreatorControls />
            <CreatorViewContext.Consumer>
              {({ currentId }) => <output>{currentId}</output>}
            </CreatorViewContext.Consumer>
          </CreatorViewProvider>
        </LiveCreatorContext.Provider>
      </MemoryRouter>
    );
  }
  const { container } = renderWith({ withQuery: true }).render(<Finishing />);
  fireEvent.click(screen.getByText("Finish"));
  await waitFor(() => expect(container.querySelector("output")).toHaveTextContent("talks"));
});

it("asks for an answer in the field and mentions the question only while the panel is hidden", async () => {
  const start = {
    ...conversation,
    turns: [
      { id: "ask", role: "user" as const, text: "Edit something" },
      { id: "question", role: "assistant" as const, kind: "question" as const, text: "Which one?" },
    ],
  };
  renderWith({ withQuery: true }).render(<Harness start={start} />);
  const field = await screen.findByTestId("live-creator-prompt");
  expect(field).toHaveAttribute("placeholder", "Write your answer…");
  fireEvent.focus(field);
  expect(field).toHaveAttribute("placeholder", "Write your answer…");
  expect(screen.queryByText("AI is waiting for your reply")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Hide the conversation" }));
  expect(screen.getByText("AI is waiting for your reply")).toBeVisible();
});

it("sends the request that opened the conversation once, about the element it was made on", async () => {
  const entry = { firstRequest: { about: { id: "talks", label: "Negotiation" }, text: "Shorten" } };
  send.mockClear();
  renderWith({ withQuery: true }).render(
    <Harness start={{ ...initial, brief: "" }} entry={entry} />,
  );
  expect(await screen.findByText("About “Negotiation”: Shorten")).toBeVisible();
  expect(send).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId("live-creator-prompt")).toHaveValue("");
});
