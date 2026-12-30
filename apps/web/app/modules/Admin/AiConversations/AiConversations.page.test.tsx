import { createRemixStub } from "@remix-run/testing";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import AiConversationsPage from "./AiConversations.page";

const listState = vi.hoisted(() => ({ empty: false, externalSource: "", handoff: false }));

vi.mock("~/modules/Courses/Lesson/AiMentorLesson/components/ChatMessage", () => ({
  default: ({ content }: { content: string }) => <p>{content}</p>,
}));

vi.mock("~/hooks/usePermissions", () => ({ usePermissions: () => ({ permissions: [] }) }));
vi.mock("~/components/UserProfile/UserAvatar", () => ({ UserAvatar: () => null }));

vi.mock("~/api/queries/admin/useAdminAiThread", () => ({
  useAdminAiThread: (id: string) => ({
    data: {
      id,
      title: `Conversation ${id}`,
      owner: { firstName: "Alex", lastName: "Learner" },
      type: listState.handoff ? "assistant" : "practice",
      status: "completed",
      language: "en",
      createdAt: "2026-09-10T10:00:00Z",
      lastActivityAt: "2026-09-10T10:05:00Z",
      evaluation: null,
    },
    isPending: false,
    isError: false,
  }),
}));
vi.mock("~/api/queries/admin/useAdminAiThreadMessages", () => ({
  useAdminAiThreadMessages: () => ({
    data: {
      pages: [
        {
          data: listState.handoff
            ? [
                {
                  id: "offered",
                  role: "assistant",
                  content: "First suggestion",
                  status: "complete",
                },
                {
                  id: "opened",
                  role: "assistant",
                  content: "Open the creator",
                  status: "complete",
                  openedCreator: "automations",
                },
              ]
            : [],
        },
      ],
    },
    isPending: false,
    isError: false,
    hasNextPage: false,
  }),
}));

const buildThreads = () => ({
  data: (listState.empty ? [] : ["active", "completed", "archived"]).map((status) => ({
    id: status,
    title: `Conversation ${status}`,
    openingPreview: "Welcome",
    owner: listState.externalSource
      ? null
      : { firstName: "Alex", lastName: "Learner", profilePictureUrl: "/avatar.png" },
    source: listState.externalSource || "mentingo",
    type: "practice",
    courseTitle: null,
    status,
    lastActivityAt: "2026-09-10T10:00:00Z",
  })),
  pagination: { totalItems: listState.empty ? 0 : 3 },
});

vi.mock("~/api/queries/admin/useAdminAiThreads", async () => {
  const { useState } = await import("react");

  return {
    useAdminAiThreads: () => {
      // Stable between renders, like cached query data; the table resets itself on new data.
      const [data] = useState(buildThreads);

      return { data, isPending: false, isFetching: false, isError: false, refetch: vi.fn() };
    },
  };
});

const Page = createRemixStub([
  { path: "/admin/ai-conversations/:threadId?", Component: AiConversationsPage },
]);

/** Longer than the search debounce, so a leftover search would have reached the URL. */
const SEARCH_DEBOUNCE_WAIT = 700;

describe("AI conversations", () => {
  it("only annotates a confirmed handoff at its original message", async () => {
    listState.handoff = true;
    renderWith({ withQuery: true }).render(
      <Page initialEntries={["/admin/ai-conversations/active"]} />,
    );
    const notice = await screen.findByText(/Further messages are kept in the creator session/);
    expect(notice.parentElement).toHaveTextContent("Open the creator");
    expect(notice.parentElement).not.toHaveTextContent("First suggestion");
  });
  it.each(["Slack", "Discord", "WhatsApp"])(
    "marks synced %s conversations in the list",
    async (platform) => {
      listState.externalSource = platform.toLowerCase();
      renderWith().render(<Page initialEntries={["/admin/ai-conversations"]} />);
      const icons = await screen.findAllByRole("img", { name: platform });
      expect(icons).toHaveLength(3);
      expect(screen.queryByText(/Alex Learner/)).not.toBeInTheDocument();
    },
  );
  beforeEach(() => {
    listState.empty = false;
    listState.handoff = false;
    listState.externalSource = "";
  });
  it("clears a pending search together with the other filters", async () => {
    renderWith().render(<Page initialEntries={["/admin/ai-conversations?status=archived"]} />);
    await screen.findByTestId("admin-ai-conversation-active");
    fireEvent.change(screen.getByTestId("admin-ai-conversations-search"), {
      target: { value: "pending" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset all filters" }));
    await act(() => new Promise((resolve) => setTimeout(resolve, SEARCH_DEBOUNCE_WAIT)));
    expect(screen.getByTestId("admin-ai-conversations-search")).toHaveValue("");
    expect(screen.getByTestId("admin-ai-conversation-active")).toHaveAttribute(
      "href",
      "/admin/ai-conversations/active",
    );
  });
  it.each([
    ["", "No conversations yet."],
    ["?search=missing", "No conversations match these filters."],
  ])("explains an empty list (%s)", async (search, message) => {
    listState.empty = true;
    renderWith().render(<Page initialEntries={[`/admin/ai-conversations${search}`]} />);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(
      within(screen.getByTestId("admin-ai-conversations-list")).queryByRole("link"),
    ).not.toBeInTheDocument();
  });
  it("opens a conversation in place of the list and returns to the same filters", async () => {
    renderWith().render(
      <Page initialEntries={["/admin/ai-conversations?status=archived&page=2&perPage=10"]} />,
    );
    // Page 2 does not exist for three conversations, so the list settles on the first page.
    const listSearch = "?status=archived&perPage=10";
    await waitFor(() =>
      expect(screen.getByTestId("admin-ai-conversation-active")).toHaveAttribute(
        "href",
        `/admin/ai-conversations/active${listSearch}`,
      ),
    );
    fireEvent.click(screen.getByTestId("admin-ai-conversation-active"));

    const back = await screen.findByTestId("admin-ai-conversations-back");
    expect(back).toHaveAttribute("href", `/admin/ai-conversations${listSearch}`);
    expect(screen.queryByTestId("admin-ai-conversations-list")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Conversation active" }),
    ).toBeInTheDocument();

    fireEvent.click(back);
    expect(await screen.findByTestId("admin-ai-conversations-list")).toBeInTheDocument();
  });
  it("lists each conversation with its person, type and status", async () => {
    renderWith().render(<Page initialEntries={["/admin/ai-conversations"]} />);
    await screen.findByRole("heading", { level: 1, name: "AI Assistant" });
    const row = screen.getByTestId("admin-ai-conversation-completed").closest("tr");
    if (!row) throw new Error("Expected the conversation to be a table row");

    expect(row).toHaveTextContent("Conversation completed");
    expect(row).toHaveTextContent("Alex Learner");
    expect(row).toHaveTextContent("Practice session");
    expect(row).toHaveTextContent("Completed");
  });
});
