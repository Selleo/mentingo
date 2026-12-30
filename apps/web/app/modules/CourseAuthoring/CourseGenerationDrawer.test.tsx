import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { listAuthoringSessions, openAuthoringSession } from "./courseAuthoring.api";
import { CourseGenerationDrawer } from "./CourseGenerationDrawer";

import type { ListAuthoringSessionsResponse } from "~/api/generated-api";

const apiState = vi.hoisted(() => ({ emptyList: false }));

const COURSE_ID = "00000000-0000-4000-8000-000000000001";
const TOTAL_SESSIONS = 24;

const allSessions = Array.from({ length: TOTAL_SESSIONS }, (_, index) => ({
  sessionId: `00000000-0000-4000-8000-00000000${String(index + 1).padStart(4, "0")}`,
  courseId: COURSE_ID,
  language: "en" as const,
  status: "active" as const,
  title: `Chat ${index + 1}`,
  createdAt: "2026-09-22T08:00:00.000Z",
  lastActivityAt: "2026-09-22T09:00:00.000Z",
}));

vi.mock("~/api/queries/useCurrentUser", () => ({
  useCurrentUser: () => ({ data: {} }),
}));

vi.mock("./CourseGenerationSession", () => ({
  CourseGenerationSession: ({
    sessionId,
    onSessionUnavailable,
  }: {
    sessionId: string;
    onSessionUnavailable: (sessionId: string) => Promise<void>;
  }) => (
    <>
      <output aria-label="Open conversation">{sessionId}</output>
      <button onClick={() => void onSessionUnavailable(sessionId)}>
        Report unavailable session
      </button>
    </>
  ),
}));

vi.mock("./courseAuthoring.api", () => ({
  openAuthoringSession: vi.fn(),
  listAuthoringSessions: vi.fn(
    async (
      _courseId: string,
      params?: { page?: number; perPage?: number; keyword?: string },
    ): Promise<ListAuthoringSessionsResponse> => {
      const page = params?.page ?? 1;
      const perPage = params?.perPage ?? 20;
      if (apiState.emptyList) return { data: [], pagination: { totalItems: 0, page, perPage } };
      const keyword = params?.keyword;
      const filtered = keyword
        ? allSessions.filter((session) =>
            session.title.toLowerCase().includes(keyword.toLowerCase()),
          )
        : allSessions;
      const start = (page - 1) * perPage;
      return {
        data: filtered.slice(start, start + perPage),
        pagination: { totalItems: filtered.length, page, perPage },
      };
    },
  ),
}));

describe("CourseGenerationDrawer session menu", () => {
  beforeEach(() => {
    apiState.emptyList = false;
    vi.mocked(listAuthoringSessions).mockClear();
    vi.mocked(openAuthoringSession).mockClear();
    window.sessionStorage.clear();
  });

  it("returns the curriculum to the accessibility tree without unmounting the conversation", async () => {
    const workspace = (open: boolean) => (
      <>
        <button>Review lesson</button>
        <CourseGenerationDrawer
          courseId={COURSE_ID}
          language="en"
          requestedSessionId={allSessions[0].sessionId}
          open={open}
          onOpenChange={() => {}}
        />
      </>
    );
    const { rerender } = renderWith().withQuery().withI18n().render(workspace(false));
    const review = () => screen.getByRole("button", { name: "Review lesson" });
    expect(review()).toBeVisible();
    rerender(workspace(true));
    const conversation = await screen.findByLabelText("Open conversation");
    expect(screen.queryByRole("button", { name: "Review lesson" })).toBeNull();
    rerender(workspace(false));
    expect(review()).toBeVisible();
    expect(conversation).not.toBeInTheDocument();
    rerender(workspace(true));
    expect(await screen.findByLabelText("Open conversation")).toBe(conversation);
  });

  it("opens the linked older conversation and allows selecting a different one", async () => {
    const user = userEvent.setup();
    const onSessionChange = vi.fn();
    renderWith()
      .withQuery()
      .withI18n()
      .render(
        <CourseGenerationDrawer
          courseId={COURSE_ID}
          language="en"
          requestedSessionId={allSessions[23].sessionId}
          onSessionChange={onSessionChange}
          open
          onOpenChange={() => {}}
        />,
      );

    expect(await screen.findByLabelText("Open conversation")).toHaveTextContent(
      allSessions[23].sessionId,
    );
    await user.click(await screen.findByTestId("course-authoring-session-menu-trigger"));
    const list = await screen.findByTestId("course-authoring-session-menu-list");
    await user.click(await within(list).findByText("Chat 1"));
    await waitFor(() =>
      expect(screen.getByLabelText("Open conversation")).toHaveTextContent(
        allSessions[0].sessionId,
      ),
    );
    expect(onSessionChange).toHaveBeenCalledWith(allSessions[0].sessionId);
  });

  it("opens a newly linked session while the drawer is already mounted", async () => {
    const { rerender } = renderWith()
      .withQuery()
      .withI18n()
      .render(
        <CourseGenerationDrawer
          courseId={COURSE_ID}
          language="en"
          open
          onOpenChange={() => {}}
          requestedSessionId={allSessions[0].sessionId}
        />,
      );
    expect(await screen.findByLabelText("Open conversation")).toHaveTextContent(
      allSessions[0].sessionId,
    );
    rerender(
      <CourseGenerationDrawer
        courseId={COURSE_ID}
        language="en"
        open
        onOpenChange={() => {}}
        requestedSessionId={allSessions[23].sessionId}
      />,
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Open conversation")).toHaveTextContent(
        allSessions[23].sessionId,
      ),
    );
  });

  it("keeps the popover open and appends more sessions when Load more is clicked", async () => {
    const user = userEvent.setup();
    renderWith()
      .withQuery()
      .withI18n()
      .render(
        <CourseGenerationDrawer courseId={COURSE_ID} language="en" open onOpenChange={() => {}} />,
      );

    const trigger = await screen.findByTestId("course-authoring-session-menu-trigger");
    await user.click(trigger);

    const list = await screen.findByTestId("course-authoring-session-menu-list");
    await waitFor(() => expect(within(list).getByText("Chat 1")).toBeInTheDocument());

    const loadMoreButton = await screen.findByRole("button", { name: /load more/i });
    await user.click(loadMoreButton);

    await waitFor(() => expect(within(list).getByText("Chat 16")).toBeInTheDocument());

    expect(screen.getByTestId("course-authoring-session-menu-search")).toBeInTheDocument();
    expect(screen.getByTestId("course-authoring-session-menu-list")).toBeInTheDocument();
  });

  it("keeps a selected session from a later page selected after the first-page query updates", async () => {
    const user = userEvent.setup();
    renderWith()
      .withQuery()
      .withI18n()
      .render(
        <CourseGenerationDrawer courseId={COURSE_ID} language="en" open onOpenChange={() => {}} />,
      );

    await user.click(await screen.findByTestId("course-authoring-session-menu-trigger"));
    const list = await screen.findByTestId("course-authoring-session-menu-list");
    await waitFor(() => expect(within(list).getByText("Chat 1")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /load more/i }));
    await waitFor(() => expect(within(list).getByText("Chat 16")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /load more/i }));
    await waitFor(() => expect(within(list).getByText("Chat 24")).toBeInTheDocument());

    const olderSessionItem = within(list).getByTestId(
      "course-authoring-session-menu-item-00000000-0000-4000-8000-000000000024",
    );
    await user.click(olderSessionItem);

    await waitFor(() =>
      expect(screen.getByTestId("course-authoring-session-menu-trigger")).toHaveTextContent(
        "Chat 24",
      ),
    );
  });
  it.each([false, true])(
    "keeps an unavailable session selected without creating or switching conversations (empty list=%s)",
    async (emptyList) => {
      const onSessionChange = vi.fn();
      renderWith()
        .withQuery()
        .withI18n()
        .render(
          <CourseGenerationDrawer
            courseId={COURSE_ID}
            language="en"
            requestedSessionId={allSessions[23].sessionId}
            onSessionChange={onSessionChange}
            open
            onOpenChange={() => {}}
          />,
        );
      await screen.findByLabelText("Open conversation");
      const beforeRefresh = vi.mocked(listAuthoringSessions).mock.calls.length;
      apiState.emptyList = emptyList;
      fireEvent.click(screen.getByRole("button", { name: "Report unavailable session" }));
      await waitFor(() =>
        expect(vi.mocked(listAuthoringSessions).mock.calls.length).toBeGreaterThan(beforeRefresh),
      );
      expect(screen.getByLabelText("Open conversation")).toHaveTextContent(
        allSessions[23].sessionId,
      );
      expect(openAuthoringSession).not.toHaveBeenCalled();
      expect(onSessionChange).not.toHaveBeenCalled();
    },
  );
});
