import { act, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import i18next from "~/utils/mocks/i18next.mock";
import { renderWith } from "~/utils/testUtils";

import mediaRegression from "../../../../../../docs/evaluation-datasets/course-generator-media-v1.json";

import { AuthoringActivityRail, AuthoringToolActivity } from "./AuthoringActivityRail";

import type { AssetTaskView } from "../courseAuthoring.types";

vi.mock("~/api/queries/useCourseAuthoringLinkPreviewQuery", () => ({
  useCourseAuthoringLinkPreviewQuery: () => ({ data: undefined, isLoading: false }),
}));

const assetTask: AssetTaskView = {
  taskId: "task-asset",
  parentTaskId: "task-parent",
  status: "waiting_author",
  revision: 3,
  question: "Approve another diagram submission?",
  action: "asset.retry_submission",
  ready: false,
  terminalFailure: false,
  request: {
    assetId: "asset-1",
    operationId: "operation-1",
    purpose: "lesson",
    required: false,
    altText: "A safety diagram",
    source: { type: "generated", content: "A safety diagram", visualQuery: "safety" },
  },
};

const retryAssetTask: AssetTaskView = {
  ...assetTask,
  taskId: "task-retry",
  request: {
    ...assetTask.request,
    assetId: "asset-retry",
    operationId: "operation-retry",
    source: { type: "generated", content: "A new safety diagram", visualQuery: "safety" },
  },
  action: "asset.retry_submission",
};

describe("AuthoringActivityRail asset decisions", () => {
  it("counts paginated source reads as one activity in Live work", async () => {
    const user = userEvent.setup();
    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[]}
        tools={Array.from({ length: 20 }, (_, index) => ({
          taskId: "plan",
          sequence: index + 1,
          tool: {
            toolCallId: `read-${index}`,
            toolName: "read_selected_sources",
            display: "Selected file evidence loaded",
            status: "completed" as const,
            result: null,
          },
        }))}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );
    const liveWork = screen.getByRole("button", { name: /Live work/ });
    expect(liveWork).toHaveTextContent("1 of 1 complete");
    await user.click(liveWork);
    expect(screen.getAllByText("Selected file evidence loaded")).toHaveLength(1);
  });

  it("explains paid retry approval in Polish while retaining the provider message in Details", async () => {
    await i18next.changeLanguage("pl");
    try {
      renderWith().render(
        <AuthoringActivityRail
          tasks={[]}
          questions={[]}
          assetTasks={[assetTask]}
          applications={[]}
          connection="live"
          onRetry={vi.fn()}
          onStopRequest={vi.fn()}
          onAnswer={vi.fn()}
          onAssetAction={vi.fn()}
          onSkipAsset={vi.fn()}
        />,
      );
      expect(screen.getByText(/Nie udało się potwierdzić, że ta grafika powstała/)).toBeVisible();
      expect(screen.getByText("Szczegóły")).toBeVisible();
      expect(screen.getByText(assetTask.question!)).not.toBeVisible();
    } finally {
      await act(async () => {
        await i18next.changeLanguage("en");
      });
    }
  });

  it("keeps long descriptions and provider diagnostics behind Details until opened", async () => {
    const user = userEvent.setup();
    const longTitle =
      "A detailed timeline of the historical development of artificial intelligence. ".repeat(5);
    const prompt = "Create a large timeline with milestones and full explanations.";
    const diagnostic = "The provider may have accepted the request without returning a receipt.";
    renderWith().render(
      <AuthoringActivityRail
        tasks={[]}
        questions={[]}
        assetTasks={[
          {
            ...assetTask,
            question: diagnostic,
            request: {
              ...assetTask.request,
              altText: longTitle,
              source: { type: "generated", visualQuery: "safety", content: prompt },
            },
          },
        ]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    expect(screen.getByText("Generated visual")).toBeVisible();
    expect(screen.getByText(/We couldn't confirm that this image was created/)).toBeVisible();
    expect(screen.getByText(longTitle.trim())).not.toBeVisible();
    expect(screen.getByText(diagnostic)).not.toBeVisible();
    expect(screen.getByText(`Generated visual: ${prompt}`)).not.toBeVisible();
    await user.click(screen.getByText("Details"));
    expect(screen.getByText(longTitle.trim())).toBeVisible();
    expect(screen.getByText(diagnostic)).toBeVisible();
    expect(screen.getByText(`Generated visual: ${prompt}`)).toBeVisible();
  });

  it.each([
    {
      required: true,
      revision: 3,
      action: "asset.retry_submission" as const,
      busy: false,
      retryDisabled: false,
      skipDisabled: true,
    },
    {
      required: false,
      revision: null,
      action: "asset.retry_submission" as const,
      busy: false,
      retryDisabled: true,
      skipDisabled: false,
    },
    {
      required: false,
      revision: 3,
      action: null,
      busy: false,
      retryDisabled: true,
      skipDisabled: false,
    },
    {
      required: false,
      revision: 3,
      action: "asset.retry_submission" as const,
      busy: true,
      retryDisabled: true,
      skipDisabled: false,
    },
  ])(
    "preserves the retry and skip gates: %j",
    ({ required, revision, action, busy, retryDisabled, skipDisabled }) => {
      renderWith().render(
        <AuthoringActivityRail
          busy={busy}
          tasks={[]}
          questions={[]}
          assetTasks={[
            { ...assetTask, revision, action, request: { ...assetTask.request, required } },
          ]}
          applications={[]}
          connection="live"
          onRetry={vi.fn()}
          onStopRequest={vi.fn()}
          onAnswer={vi.fn()}
          onAssetAction={vi.fn()}
          onSkipAsset={vi.fn()}
        />,
      );
      const retry = screen.queryByRole("button", { name: "Retry image" });
      const skip = screen.queryByRole("button", { name: "Skip image" });
      if (!action || revision === null) expect(retry).not.toBeInTheDocument();
      else if (retryDisabled) expect(retry).toBeDisabled();
      else expect(retry).toBeEnabled();
      if (skipDisabled) expect(skip).not.toBeInTheDocument();
      else expect(skip).toBeEnabled();
    },
  );

  it("folds web research behind one live status line while it is running", async () => {
    const user = userEvent.setup();
    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[]}
        tools={[
          {
            tool: {
              toolCallId: "web-only",
              toolName: "web_search",
              display: "Searching the web",
              status: "started",
              result: null,
            },
            sequence: 1,
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    const liveWork = screen.getByRole("button", { name: /Live work/ });
    expect(liveWork).toHaveAttribute("aria-expanded", "false");
    expect(liveWork).toHaveTextContent("Searching the web");
    expect(liveWork).toHaveTextContent("0:00");
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByTestId("course-authoring-tool-web-only")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Live work/ }));
    expect(screen.getByTestId("course-authoring-tool-web-only")).toBeInTheDocument();
  });

  it.each([
    ["route_working", "Reading your request…"],
    ["planning", "Planning your course…"],
    ["writing", "Generating your lesson…"],
    ["editing", "Updating your course…"],
    ["asset_working", "Creating a visual…"],
    ["source_working", "Searching sources…"],
    ["researching", "Searching sources…"],
    ["preparing", "Preparing your response…"],
  ])("localizes the %s task phase", (phase, label) => {
    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[
          {
            taskId: "task-phase",
            requestId: "request-phase",
            phase,
            status: "running",
            errorCode: null,
            outputId: null,
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    expect(screen.getByText(label)).toBeVisible();
  });

  it("shows short actions separately from execution tasks", async () => {
    const user = userEvent.setup();
    renderWith().render(
      <AuthoringActivityRail
        compact
        planSteps={["Research Mentingo", "Plan the outline", "Draft the lessons"]}
        tasks={[
          {
            taskId: "task-1",
            requestId: "request-1",
            kind: "plan",
            status: "running",
            errorCode: null,
            outputId: null,
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    expect(screen.getByText("Live work")).toBeVisible();
    expect(screen.getByText("Planning the course outline…")).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Live work/ }));
    expect(screen.getByText("Research Mentingo")).toBeVisible();
    expect(screen.getByText("Plan the outline")).toBeVisible();
    expect(screen.getByText("Draft the lessons")).toBeVisible();
  });
  it("sends the asset action with its task revision and exposes omission", async () => {
    const user = userEvent.setup();
    const onAssetAction = vi.fn();
    const onSkipAsset = vi.fn();

    renderWith().render(
      <AuthoringActivityRail
        tasks={[
          {
            taskId: "task-asset",
            requestId: "request-1",
            status: "waiting_author",
            errorCode: null,
            outputId: null,
          },
          {
            taskId: "task-retry",
            requestId: "request-1",
            status: "failed",
            errorCode: null,
            outputId: null,
          },
        ]}
        questions={[]}
        assetTasks={[assetTask, retryAssetTask]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={onAssetAction}
        onSkipAsset={onSkipAsset}
      />,
    );

    expect(screen.getAllByText(/A safety diagram/).length).toBeGreaterThan(0);
    await user.click(screen.getAllByRole("button", { name: "Retry image" })[0]);
    expect(onAssetAction).toHaveBeenCalledWith(assetTask, "asset.retry_submission");
    await user.click(screen.getAllByRole("button", { name: "Retry image" })[1]);
    expect(onAssetAction).toHaveBeenCalledWith(retryAssetTask, "asset.retry_submission");
    await user.click(screen.getAllByRole("button", { name: "Skip image" })[0]);
    expect(onSkipAsset).toHaveBeenCalledWith("asset-1");
  });

  it.each([false, true])(
    "reviews a failed podcast separately from images (image present: %s)",
    async (withImage) => {
      const [fixture] = mediaRegression.features[0].items;
      const { purpose, status, required } = fixture.input;
      if (purpose !== "podcast" || status !== "failed") throw new Error("Invalid podcast fixture");
      const onRetry = vi.fn();
      const podcast: AssetTaskView = {
        ...assetTask,
        taskId: "task-podcast",
        status,
        action: null,
        revision: null,
        question: null,
        request: {
          ...assetTask.request,
          assetId: "asset-podcast",
          purpose,
          required,
          altText: "Lesson discussion",
          source: { type: "podcast", content: "Explore the trade-off" },
        },
      };
      renderWith().render(
        <AuthoringActivityRail
          tasks={[]}
          questions={[]}
          assetTasks={withImage ? [assetTask, podcast] : [podcast]}
          applications={[]}
          connection="live"
          omittedOptionalAssetIds={[podcast.request.assetId]}
          onRetry={onRetry}
          onStopRequest={vi.fn()}
          onAnswer={vi.fn()}
          onAssetAction={vi.fn()}
          onSkipAsset={vi.fn()}
        />,
      );

      expect(
        screen.getByRole("heading", { name: fixture.expectedOutput.heading }),
      ).toBeInTheDocument();
      const podcasts = within(screen.getByRole("region", { name: fixture.expectedOutput.heading }));
      for (const name of fixture.expectedOutput.disallowedActions) {
        expect(podcasts.queryByRole("button", { name })).not.toBeInTheDocument();
      }
      const images = screen.queryByRole("region", { name: "Images to review" });
      if (withImage) {
        expect(images).toBeInTheDocument();
        expect(
          within(screen.getByRole("region", { name: "Images to review" })).queryByRole("button", {
            name: "Retry podcast",
          }),
        ).not.toBeInTheDocument();
      } else {
        expect(images).not.toBeInTheDocument();
      }
      await userEvent
        .setup()
        .click(podcasts.getByRole("button", { name: fixture.expectedOutput.action }));
      expect(onRetry.mock.calls.some(([taskId]) => taskId === podcast.taskId)).toBe(
        fixture.expectedOutput.retryTargetsOriginalAsset,
      );
    },
  );

  it("offers omission instead of retry only for a terminally failed podcast", async () => {
    const onSkipAsset = vi.fn();
    const podcast: AssetTaskView = {
      ...assetTask,
      status: "failed",
      action: null,
      revision: null,
      question: null,
      terminalFailure: true,
      request: {
        ...assetTask.request,
        purpose: "podcast",
        altText: "Lesson discussion",
        source: { type: "podcast", content: "Explore the trade-off" },
      },
    };
    renderWith().render(
      <AuthoringActivityRail
        tasks={[]}
        questions={[]}
        assetTasks={[
          podcast,
          { ...podcast, taskId: "running", status: "running", terminalFailure: false },
        ]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={onSkipAsset}
      />,
    );

    expect(screen.getAllByRole("button", { name: "Omit podcast" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Retry podcast" })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Omit podcast" }));
    expect(onSkipAsset).toHaveBeenCalledWith(podcast.request.assetId);
  });

  it("keeps the running task stop action compact and request-scoped", async () => {
    const user = userEvent.setup();
    const onStopRequest = vi.fn();

    renderWith().render(
      <AuthoringActivityRail
        tasks={[
          {
            taskId: "task-running",
            requestId: "request-running",
            status: "running",
            errorCode: null,
            outputId: null,
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={onStopRequest}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    const stop = screen.getByRole("button", { name: "Stop request" });
    expect(stop).toHaveClass("size-7");
    expect(stop).not.toHaveTextContent("Stop request");
    await user.click(stop);
    expect(onStopRequest).toHaveBeenCalledWith("request-running");
  });

  it("discards a request waiting for author input", async () => {
    const user = userEvent.setup();
    const onDiscardRequest = vi.fn();

    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[
          {
            taskId: "task-waiting",
            requestId: "request-waiting",
            status: "waiting_author",
            errorCode: null,
            outputId: null,
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onDiscardRequest={onDiscardRequest}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Discard request" }));
    expect(onDiscardRequest).toHaveBeenCalledWith("request-waiting");
  });

  it("uses meaningful inline compact activity rows without dashboard chrome", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const onStopRequest = vi.fn();

    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[
          {
            taskId: "task-research",
            requestId: "request-research",
            kind: "research",
            status: "running",
            errorCode: null,
            outputId: null,
          },
          {
            taskId: "task-edit",
            requestId: "request-edit",
            kind: "edit",
            status: "failed",
            errorCode: "task_execution_failed",
            outputId: null,
          },
          {
            taskId: "task-lesson",
            requestId: "request-lesson",
            kind: "lesson",
            status: "succeeded",
            errorCode: null,
            outputId: null,
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={onRetry}
        onStopRequest={onStopRequest}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: /Live work/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getAllByText("Searching sources…").length).toBeGreaterThan(0);
    expect(screen.getByText("Updating your course")).toBeVisible();
    expect(screen.getByText("This step could not finish.")).toBeVisible();
    expect(screen.queryByText("task_execution_failed")).toBeNull();
    expect(screen.getByText("Live work")).toBeVisible();
    expect(screen.queryByText("live")).toBeNull();
    expect(screen.getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
    expect(screen.queryByText("succeeded")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Stop request" }));
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onStopRequest).toHaveBeenCalledWith("request-research");
    expect(onRetry).toHaveBeenCalledWith("task-edit");
  });

  it("does not expose usage or pricing in the authoring interface", () => {
    renderWith().render(
      <AuthoringActivityRail
        tasks={[]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    expect(screen.queryByText(/usage|tokens|USD|invocations/i)).toBeNull();
  });
});

describe("AuthoringActivityRail live work", () => {
  const compactRail = (status: "running" | "succeeded") => (
    <AuthoringActivityRail
      compact
      tasks={[
        {
          taskId: "task-1",
          requestId: "request-1",
          kind: "plan",
          phase: "generating_lesson",
          status,
          errorCode: null,
          outputId: null,
        },
      ]}
      questions={[]}
      assetTasks={[]}
      applications={[]}
      connection="live"
      onRetry={vi.fn()}
      onStopRequest={vi.fn()}
      onAnswer={vi.fn()}
      onAssetAction={vi.fn()}
      onSkipAsset={vi.fn()}
    />
  );

  it("labels direct page extraction separately from search and shows its URL", () => {
    renderWith().render(
      <AuthoringToolActivity
        tool={{
          toolCallId: "read-link",
          toolName: "web_extract",
          display: "https://owasp.org/",
          status: "completed",
          result: { query: "https://owasp.org/", sourceCount: 1 },
        }}
      />,
    );
    expect(screen.getByText("Read linked page")).toBeVisible();
    expect(screen.getByText("https://owasp.org/")).toBeVisible();
    expect(screen.queryByText("Searched the web")).toBeNull();
  });

  it("shows fetched source citations and excludes unsafe or duplicate URLs", () => {
    renderWith().render(
      <AuthoringToolActivity
        tool={{
          toolCallId: "fetched-sources",
          toolName: "web_extract",
          display: "Read page",
          status: "completed",
          result: {
            sources: [
              { url: "https://example.com/docs", title: "Platform documentation" },
              { url: "https://example.com/docs", title: "Duplicate" },
              { url: "javascript:alert(1)", title: "Unsafe" },
            ],
          },
        }}
      />,
    );
    expect(screen.getAllByTestId("authoring-source-chip")).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Platform documentation/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Unsafe|Duplicate/ })).toBeNull();
  });

  it.each([
    ["started", "Synthesizing saved sources"],
    ["completed", "Source synthesis complete"],
    ["failed", "Source synthesis failed"],
    ["stopped", "Source synthesis incomplete"],
  ] as const)("renders local synthesis separately from searches: %s", (status, label) => {
    renderWith().render(
      <AuthoringToolActivity
        tool={{
          toolCallId: "local-synthesis",
          toolName: "research_synthesis",
          display: status === "completed" ? "9/9" : "3/9",
          status,
          result: { query: "This is not an external search query" },
        }}
      />,
    );
    expect(screen.getByText(label)).toBeVisible();
    expect(
      screen.getByText(status === "completed" ? "Topics assessed: 9/9" : "Topics assessed: 3/9"),
    ).toBeVisible();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByText("This is not an external search query")).toBeNull();
    const activity = screen.getByTestId("course-authoring-tool-local-synthesis");
    expect(activity.querySelector(".animate-spin")).toBeNull();
    expect(activity.querySelector(".motion-safe\\:animate-spin") !== null).toBe(
      status === "started",
    );
  });

  it.each(["stopped", "completed"] as const)(
    "shows incomplete synthesis without claiming any topics were assessed: %s",
    (status) => {
      renderWith().render(
        <AuthoringToolActivity
          tool={{
            toolCallId: "incomplete-synthesis",
            toolName: "research_synthesis",
            display: "0/3",
            status,
          }}
        />,
      );
      expect(screen.getByText("Source synthesis incomplete")).toBeVisible();
      expect(screen.getByText("Topics assessed: 0/3")).toBeVisible();
      expect(screen.queryByText("Source synthesis complete")).toBeNull();
    },
  );

  it("shows synthesis progress with the current topic and turns complete when done", () => {
    const { rerender } = renderWith().render(
      <AuthoringToolActivity
        tool={{
          toolCallId: "synthesis",
          toolName: "research_synthesis",
          display: "6/11 · KSeF offline mode",
          status: "started",
          result: null,
        }}
      />,
    );

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "55");
    expect(screen.getByText("Topics assessed: 6/11")).toBeVisible();
    expect(screen.getByText("KSeF offline mode")).toBeVisible();

    rerender(
      <AuthoringToolActivity
        tool={{
          toolCallId: "synthesis",
          toolName: "research_synthesis",
          display: "11/11",
          status: "completed",
          result: null,
        }}
      />,
    );

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByText("Source synthesis complete")).toBeVisible();
    expect(screen.queryByText("KSeF offline mode")).toBeNull();
  });

  it("shows exact search queries beneath the individual tool row", () => {
    renderWith().render(
      <AuthoringToolActivity
        tool={{
          toolCallId: "chat-search",
          toolName: "web_search",
          display: "Searched the web",
          status: "completed",
          result: { query: "A detailed search query" },
        }}
      />,
    );

    expect(screen.getByText("Searched the web")).toBeVisible();
    expect(screen.getByRole("listitem")).toHaveTextContent("A detailed search query");
  });

  it("groups completed web searches and keeps exact query history visible", async () => {
    const user = userEvent.setup();
    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[]}
        tools={[
          {
            taskId: "research-task",
            sequence: 1,
            tool: {
              toolCallId: "search-one",
              toolName: "web_search",
              display: "First web search",
              status: "completed",
              result: {
                query: "Mentingo authoring workflow: first query?",
                sourceCount: 2,
                sources: [{ url: "https://example.com/docs", title: "Fetched documentation" }],
              },
            },
          },
          {
            taskId: "research-task",
            sequence: 2,
            tool: {
              toolCallId: "search-two",
              toolName: "web_search",
              display: "Second web search",
              status: "completed",
              result: {
                query: "Mentingo authoring workflow: second query?",
                queries: ["Earlier saved query", "Mentingo authoring workflow: first query?"],
                sourceCount: 3,
                sources: [
                  { url: "https://example.com/docs", title: "Fetched documentation" },
                  { url: "https://example.org/manual", title: "Manual" },
                ],
              },
            },
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: /Live work/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await user.click(screen.getByRole("button", { name: /Live work/ }));
    expect(screen.getAllByText("Searched the web")).toHaveLength(1);
    expect(screen.getAllByTestId("authoring-source-chip")).toHaveLength(2);
    expect(
      within(screen.getByRole("list", { name: "Search queries" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Mentingo authoring workflow: first query?",
      "Mentingo authoring workflow: second query?",
      "Earlier saved query",
    ]);
  });

  it("keeps each failed search diagnostic visible beside queries and verified source links", () => {
    const unreadable = "Could not read https://example.com/blocked: HTTP 403.";
    const unavailable = "Search provider unavailable; no pages were searched.";
    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[]}
        tools={[
          {
            taskId: "research-task",
            sequence: 1,
            tool: {
              toolCallId: "search-one",
              toolName: "web_search",
              display: unreadable,
              status: "failed",
              result: { query: "First exact query", sourceCount: 0 },
            },
          },
          {
            taskId: "research-task",
            sequence: 2,
            tool: {
              toolCallId: "search-two",
              toolName: "web_search",
              display: unavailable,
              status: "failed",
              result: {
                query: "Second exact query",
                sourceCount: 1,
                sources: [{ url: "https://example.org/readable", title: "Readable page" }],
              },
            },
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    expect(screen.getByText("Web search failed")).toBeVisible();
    expect(screen.getByText(unreadable)).toBeVisible();
    expect(screen.getByText(unavailable)).toBeVisible();
    expect(screen.getByText("First exact query")).toBeVisible();
    expect(screen.getByText("Second exact query")).toBeVisible();
    expect(screen.getAllByTestId("authoring-source-chip")).toHaveLength(1);
    expect(screen.getByTestId("authoring-source-chip")).toHaveTextContent("example.org");
  });

  it("shows a failed search diagnostic in the assistant transcript tool row", () => {
    renderWith().render(
      <AuthoringToolActivity
        tool={{
          toolCallId: "search-empty",
          toolName: "web_search",
          display: "No search was executed because evidence collection did not reach the web step.",
          status: "failed",
          result: { sourceCount: 0 },
        }}
      />,
    );
    expect(screen.getByText(/No search was executed/)).toBeVisible();
    expect(screen.queryByTestId("authoring-source-chip")).not.toBeInTheDocument();
  });

  it("keeps queries after the first twelve inspectable from the grouped activity", async () => {
    const user = userEvent.setup();
    const queries = Array.from({ length: 13 }, (_, index) => `search query ${index + 1}`);
    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[]}
        tools={[
          {
            taskId: "research-task",
            sequence: 1,
            tool: {
              toolCallId: "search-many",
              toolName: "web_search",
              display: "Searched the web",
              status: "completed",
              result: { queries },
            },
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Live work/ }));
    expect(screen.getByText("search query 12")).toBeVisible();
    expect(screen.getByText("search query 13")).not.toBeVisible();
    await user.click(screen.getByText("+1 more queries"));
    expect(screen.getByText("search query 13")).toBeVisible();
  });

  it("shows the current step while work runs and a summary once it is done", async () => {
    const user = userEvent.setup();
    const { rerender } = renderWith().render(compactRail("running"));
    const running = screen.getByRole("button", { name: /Live work/ });
    expect(running).toHaveAttribute("aria-expanded", "false");
    expect(running).toHaveTextContent("Planning the course outline…");

    rerender(compactRail("succeeded"));
    const toggle = screen.getByRole("button", { name: /Live work/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("1 of 1 complete")).toBeVisible();
    expect(screen.queryByText("Planning the course outline…")).toBeNull();

    await user.click(toggle);
    expect(screen.getByText("Planning the course outline")).toBeVisible();
  });

  it("shows chapter planning rows and treats a succeeded planner as complete", async () => {
    const user = userEvent.setup();
    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[
          {
            taskId: "task-detailed-plan",
            requestId: "request-plan",
            kind: "detailed_plan",
            status: "succeeded",
            errorCode: null,
            outputId: null,
            workProgress: {
              stage: "validation",
              chapters: [
                { chapterId: "chapter-1", title: "Foundations", lessonCount: 3, status: "running" },
                { chapterId: "chapter-2", title: "Practice", lessonCount: 2, status: "pending" },
              ],
              completedLessons: 0,
              totalLessons: 5,
            },
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Live work/ }));
    expect(screen.getByText(/2 of 2 chapters planned/)).toBeVisible();
    expect(screen.getByText("Foundations")).toBeVisible();
    expect(screen.getByText("Practice")).toBeVisible();
    expect(screen.getByText("3 lessons")).toBeVisible();
    expect(screen.getByText("2 lessons")).toBeVisible();
    expect(screen.getAllByText("planned")).toHaveLength(2);
    expect(screen.queryByText("in progress")).toBeNull();
    expect(screen.getAllByRole("button", { name: /Live work/ })).toHaveLength(1);
    expect(screen.queryByText("task-detailed-plan")).toBeNull();
  });

  it("groups lesson tasks by chapter and keeps current lesson and request actions visible", async () => {
    const user = userEvent.setup();
    const onStopRequest = vi.fn();
    const chapterProgress = {
      stage: "lesson_generation" as const,
      chapterId: "chapter-1",
      chapterTitle: "Foundations",
    };

    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[
          {
            taskId: "lesson-complete",
            requestId: "request-lessons",
            kind: "lesson",
            status: "succeeded",
            errorCode: null,
            outputId: null,
            workProgress: {
              ...chapterProgress,
              lessonId: "lesson-1",
              lessonTitle: "Welcome",
            },
          },
          {
            taskId: "lesson-running",
            requestId: "request-lessons",
            kind: "lesson",
            status: "running",
            errorCode: null,
            outputId: null,
            workProgress: {
              ...chapterProgress,
              lessonId: "lesson-2",
              lessonTitle: "Practice the basics",
            },
          },
        ]}
        tools={[
          {
            taskId: "lesson-running",
            sequence: 3,
            tool: {
              toolCallId: "lesson-search",
              toolName: "web_search",
              display: "Searching lesson sources",
              status: "started",
              result: null,
            },
          },
          {
            taskId: "lesson-complete",
            sequence: 4,
            tool: {
              toolCallId: "lesson-research-done",
              toolName: "research",
              display: "Research complete",
              status: "completed",
              result: { query: "Foundations lesson research" },
            },
          },
        ]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={onStopRequest}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Live work/ }));
    expect(screen.getByText("Foundations")).toBeVisible();
    expect(screen.getByText("1 of 2 lessons complete in this chapter")).toBeVisible();
    expect(screen.getAllByText("Practice the basics").length).toBeGreaterThan(0);
    expect(screen.getByTestId("course-authoring-tool-lesson-search")).toBeVisible();
    expect(screen.getByText("Foundations lesson research")).toBeVisible();
    expect(screen.queryByText("Generating your lesson…")).toBeNull();
    expect(screen.getAllByRole("button", { name: /Live work/ })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Stop request" })).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Stop request" }));
    expect(onStopRequest).toHaveBeenCalledWith("request-lessons");
  });

  it("limits running lesson titles per chapter while keeping the remainder count", async () => {
    const user = userEvent.setup();
    const tasks = Array.from({ length: 20 }, (_, index) => ({
      taskId: `lesson-${index + 1}`,
      requestId: "request-many-lessons",
      kind: "lesson",
      status: "running" as const,
      errorCode: null,
      outputId: null,
      workProgress: {
        stage: "lesson_generation" as const,
        lessonId: `lesson-id-${index + 1}`,
        lessonTitle: `Lesson ${index + 1}`,
        chapterId: "chapter-large",
        chapterTitle: "Large chapter",
      },
    }));

    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={tasks}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Live work/ }));
    expect(screen.getByText("Lesson 1")).toBeVisible();
    expect(screen.getByText("Lesson 2")).toBeVisible();
    expect(screen.getByText("Lesson 3")).toBeVisible();
    expect(screen.queryByText("Lesson 4")).toBeNull();
    expect(screen.getByText("+17 more lessons running")).toBeVisible();
  });
});

describe("AuthoringActivityRail recovery", () => {
  it.each([
    { language: "en", outputId: null, skipLabel: "Skip image", required: false },
    { language: "en", outputId: null, skipLabel: "Skip image", required: true },
    { language: "pl", outputId: "lesson-proposal", skipLabel: "Pomiń obraz", required: false },
  ])(
    "explains the image failure and available actions ($language, required=$required)",
    async ({ language, outputId, skipLabel, required }) => {
      await i18next.changeLanguage(language);
      try {
        const onSkipAsset = vi.fn();
        renderWith().render(
          <AuthoringActivityRail
            tasks={[
              {
                taskId: "task-parent",
                requestId: "request",
                kind: "lesson",
                status: "succeeded",
                errorCode: null,
                outputId,
              },
              {
                taskId: assetTask.taskId,
                requestId: "request",
                kind: "asset",
                status: "failed",
                errorCode: "provider_unavailable",
                outputId: null,
                failure: {
                  code: "provider_unavailable",
                  category: "provider",
                  stage: "asset",
                  recoveryAction: "service_fix",
                  retryable: false,
                  correlationId: null,
                  affectedChapterIds: [],
                  affectedLessonIds: [],
                  detailKey: null,
                  generationRevision: 1,
                },
              },
            ]}
            questions={[]}
            assetTasks={[
              {
                ...assetTask,
                status: "failed",
                action: null,
                terminalFailure: true,
                question: "Raw provider error",
                request: { ...assetTask.request, required },
              },
            ]}
            applications={[]}
            connection="live"
            onRetry={vi.fn()}
            onStopRequest={vi.fn()}
            onAnswer={vi.fn()}
            onAssetAction={vi.fn()}
            onSkipAsset={onSkipAsset}
          />,
        );
        const saved = screen.queryByText(
          i18next.t("courseAuthoring.activityRail.lessonDraftSaved"),
        );
        if (outputId) expect(saved).toBeVisible();
        else expect(saved).not.toBeInTheDocument();
        const explanation = required
          ? "courseAuthoring.activityRail.requiredImageFailed"
          : "courseAuthoring.activityRail.optionalImageFailed";
        expect(screen.getByText(i18next.t(explanation), { exact: false })).toBeVisible();
        expect(screen.queryByText("Raw provider error")).not.toBeInTheDocument();
        if (!required) {
          expect(
            screen.queryByText(i18next.t("courseAuthoring.activityRail.failureServiceFix")),
          ).not.toBeInTheDocument();
        }
        expect(
          screen.queryByRole("button", {
            name: i18next.t("courseAuthoring.activityRail.approveRetry"),
          }),
        ).not.toBeInTheDocument();
        if (required) {
          expect(screen.queryByRole("button", { name: skipLabel })).not.toBeInTheDocument();
        } else {
          await userEvent.setup().click(screen.getByRole("button", { name: skipLabel }));
          expect(onSkipAsset).toHaveBeenCalledWith(assetTask.request.assetId);
        }
      } finally {
        await act(async () => {
          await i18next.changeLanguage("en");
        });
      }
    },
  );

  it("keeps a skipped optional image out of the failed work count", async () => {
    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[
          {
            taskId: "task-parent",
            requestId: "request",
            kind: "lesson",
            status: "succeeded",
            errorCode: null,
            outputId: "lesson-proposal",
          },
          {
            taskId: assetTask.taskId,
            requestId: "request",
            kind: "asset",
            status: "failed",
            errorCode: "provider_unavailable",
            outputId: null,
          },
        ]}
        questions={[]}
        assetTasks={[{ ...assetTask, status: "failed", action: null, terminalFailure: true }]}
        omittedOptionalAssetIds={[assetTask.request.assetId]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    const liveWork = screen.getByRole("button", { name: /Live work/ });
    expect(liveWork).toHaveTextContent("1 of 1 lessons complete");
    await userEvent.setup().click(liveWork);
    expect(screen.queryByText("failed")).not.toBeInTheDocument();
    expect(screen.getByText("Omitted")).toBeVisible();
    expect(screen.getByRole("button", { name: "Undo skip" })).toBeVisible();
  });

  it("only describes recovery as active when the task is running", async () => {
    const user = userEvent.setup();
    const recoveryTask = {
      taskId: "plan-recovery",
      requestId: "recover",
      kind: "detailed_plan" as const,
      status: "running" as const,
      errorCode: null,
      outputId: null,
      workProgress: { stage: "recovering" as const },
    };
    renderWith().render(
      <AuthoringActivityRail
        compact
        tasks={[recoveryTask, { ...recoveryTask, taskId: "queued-plan", status: "queued" }]}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Live work/ }));
    expect(screen.getAllByText("Recovering failed parts…")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();
  });

  it("only points to a real open question and never offers Autopilot a blind retry", () => {
    const inputFailure = {
      code: "needs_author_input",
      category: "author_decision" as const,
      stage: "plan",
      recoveryAction: "answer_question" as const,
      retryable: false,
      affectedChapterIds: [],
      affectedLessonIds: [],
      correlationId: null,
      detailKey: null,
      generationRevision: 1,
    };
    const waitingTask = {
      taskId: "waiting",
      requestId: "request",
      kind: "plan" as const,
      status: "waiting_author" as const,
      errorCode: null,
      outputId: null,
      failure: inputFailure,
    };
    renderWith().render(
      <AuthoringActivityRail
        tasks={[
          waitingTask,
          { ...waitingTask, taskId: "missing-question" },
          {
            ...waitingTask,
            taskId: "autopilot",
            status: "failed",
            errorCode: "autonomous_input_required",
            failure: {
              ...inputFailure,
              code: "autonomous_input_required",
              recoveryAction: "retry_failed_parts",
              retryable: true,
            },
          },
        ]}
        openQuestionTaskIds={new Set(["waiting"])}
        questions={[]}
        assetTasks={[]}
        applications={[]}
        connection="live"
        onRetry={vi.fn()}
        onStopRequest={vi.fn()}
        onAnswer={vi.fn()}
        onAssetAction={vi.fn()}
        onSkipAsset={vi.fn()}
      />,
    );

    expect(screen.getAllByText("Reply to the open question in this conversation.")).toHaveLength(1);
    expect(
      screen.getByText("This step needs your input. Send a new message with the missing detail."),
    ).toBeVisible();
    expect(screen.getByText(/Autopilot needs a decision from you/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /Retry failed parts/ })).not.toBeInTheDocument();
  });

  it.each([true, false])(
    "hides ineffective retries and offers failed-part recovery (compact=%s)",
    async (compact) => {
      const onRetry = vi.fn();
      const failure = {
        code: "planning_batch_invalid",
        category: "generation" as const,
        stage: "generate",
        recoveryAction: "retry_failed_parts" as const,
        retryable: true,
        affectedChapterIds: ["chapter-1"],
        affectedLessonIds: [],
        correlationId: null,
        detailKey: null,
        generationRevision: 0,
      };
      renderWith().render(
        <AuthoringActivityRail
          compact={compact}
          tasks={[
            {
              taskId: "failed-plan",
              requestId: "request-1",
              kind: "detailed_plan",
              status: "failed",
              errorCode: failure.code,
              outputId: null,
              failure,
            },
            {
              taskId: "broken-service",
              requestId: "request-2",
              kind: "edit",
              status: "failed",
              errorCode: "internal",
              outputId: null,
              failure: {
                ...failure,
                category: "internal",
                recoveryAction: "service_fix",
                retryable: false,
                correlationId: "support-123",
              },
            },
          ]}
          questions={[]}
          assetTasks={[]}
          applications={[]}
          connection="live"
          onRetry={onRetry}
          onStopRequest={vi.fn()}
          onAnswer={vi.fn()}
          onAssetAction={vi.fn()}
          onSkipAsset={vi.fn()}
        />,
      );
      expect(
        screen.getByText("This step stopped. Contact support if it keeps happening."),
      ).toBeVisible();
      expect(screen.getByText("Support reference: support-123")).not.toBeVisible();
      await userEvent.setup().click(screen.getByText("Details"));
      expect(screen.getByText("Support reference: support-123")).toBeVisible();
      expect(screen.getAllByRole("button", { name: "Retry failed parts" })).toHaveLength(1);
      expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
      await userEvent.setup().click(screen.getByRole("button", { name: "Retry failed parts" }));
      expect(onRetry).toHaveBeenCalledWith("failed-plan");
    },
  );
});
