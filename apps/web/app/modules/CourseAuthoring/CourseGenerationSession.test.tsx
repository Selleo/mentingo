import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseGenerationSession } from "./CourseGenerationSession";

import type { AuthoringChatMessage } from "./authoringChatTransport";
import type {
  AuthoringConnectionState,
  AuthoringEvent,
  AuthoringSession,
  AuthoringTurn,
  AssetRequestView,
  CurriculumPreviewActions,
} from "./courseAuthoring.types";

const state = vi.hoisted(() => ({
  connection: "live" as AuthoringConnectionState,
  snapshotMissing: false,
  deliver: null as null | ((event: AuthoringEvent) => void),
  reconnectAttempt: 0,
  missingDependency: false,
  assetRequests: [] as AssetRequestView[],
  questionCapability: "web_search",
  questionAnswer: "allow",
  accepted: false,
  proposalRevision: 1,
  outlineOnly: false,
  groupedReview: false,
  courseCreationDecision: null as "pending" | "applied" | null,
  additionalRequestProposals: 0,
  siblingTasks: [] as Array<{
    taskId: string;
    requestId: string;
    kind: string;
    phase?: string;
    status: string;
    errorCode: null;
    outputId: null;
  }>,
  malformedProposal: false,
  sourceSelectionFails: false,
  firstApplicationApplied: false,
  completeNextApplication: false,
  applyCalls: [] as Array<Record<string, unknown>>,
  commandCalls: [] as Array<Record<string, unknown>>,
  sourceRecords: [] as Array<{ id: string; kind: "source"; payload: Record<string, unknown> }>,
  progressRecords: [] as Array<{ id: string; kind: string; payload: Record<string, unknown> }>,
  sourceSelection: null as Record<string, unknown> | null,
  refetchCalls: 0,
  refetchFails: false,
  contextRefetchCalls: 0,
  contextRefetchFails: false,
  applicationResult: null as {
    exportId: string;
    status: "applied" | "failed" | "queued";
    reason?: string;
  } | null,
  applicationQueryCalls: [] as Array<string | null>,
  toastCalls: [] as Array<Record<string, unknown>>,
  chatMessages: [] as AuthoringChatMessage[],
  turns: [] as AuthoringTurn[],
  renderWork: false,
}));

vi.mock("./hooks/useCourseAuthoringSession", () => ({
  useCourseAuthoringSession: () => {
    const records = [
      ...(state.courseCreationDecision
        ? [
            {
              id: "course-proposal",
              kind: "proposal",
              payload: {
                id: "course-proposal",
                taskId: "create-task",
                revision: 1,
                summary: "New course",
                operations: [
                  {
                    operationId: "create-operation",
                    targetId: "draft",
                    type: "course.create",
                    dependencies: [],
                    payload: { title: "Working safely", language: "en" },
                  },
                ],
              },
            },
            ...(state.courseCreationDecision === "applied"
              ? [
                  {
                    id: "applied-course-proposal",
                    kind: "decision",
                    payload: {
                      proposalId: "course-proposal",
                      sequence: 1,
                      accepted: true,
                      status: "applied",
                    },
                  },
                ]
              : []),
          ]
        : []),
      {
        id: "content-proposal",
        kind: "proposal",
        payload: {
          id: "content-proposal",
          ...(state.groupedReview ? { taskId: "task-1" } : {}),
          revision: state.proposalRevision,
          summary: "Add the content lesson",
          assetRequests: state.assetRequests,
          assetIds: state.assetRequests.map((asset) => asset.assetId),
          outline: state.outlineOnly
            ? [{ id: "chapter-1", title: "Chapter 1", lessons: [] }]
            : null,
          operations: state.outlineOnly
            ? []
            : [
                {
                  operationId: "lesson-operation",
                  targetId: "lesson-target",
                  type: "lesson.create",
                  dependencies: state.missingDependency ? ["missing-chapter-operation"] : [],
                  payload: {
                    lessonType: "content",
                    title: "Smoke lesson",
                    description: "<p>Ready</p>",
                  },
                },
              ],
        },
      },
      ...Array.from({ length: state.additionalRequestProposals }, (_, index) => ({
        id: `lesson-proposal-${index}`,
        kind: "proposal",
        payload: {
          id: `lesson-proposal-${index}`,
          taskId: `lesson-task-${index}`,
          revision: 1,
          summary: `Add lesson ${index}`,
          operations: [
            {
              operationId: `lesson-operation-${index}`,
              targetId: `lesson-target-${index}`,
              type: "lesson.create",
              dependencies: [],
              payload: { lessonType: "content", title: `Lesson ${index}` },
            },
          ],
        },
      })),
      ...(state.accepted
        ? [
            {
              id: "accepted-content-proposal",
              kind: "decision",
              payload: { proposalId: "content-proposal", sequence: 2, accepted: true },
            },
          ]
        : []),
      ...(state.firstApplicationApplied
        ? [
            {
              id: "applied-content-proposal",
              kind: "decision",
              payload: {
                proposalId: "content-proposal",
                sequence: 3,
                accepted: true,
                status: "applied",
              },
            },
            {
              id: "next-content-proposal",
              kind: "proposal",
              payload: {
                id: "next-content-proposal",
                revision: 1,
                summary: "Add the next content lesson",
                operations: [
                  {
                    operationId: "next-lesson-operation",
                    targetId: "next-lesson-target",
                    type: "lesson.create",
                    dependencies: [],
                    payload: { lessonType: "content", title: "Next lesson" },
                  },
                ],
              },
            },
            {
              id: "accepted-next-content-proposal",
              kind: "decision",
              payload: { proposalId: "next-content-proposal", sequence: 4, accepted: true },
            },
          ]
        : []),
      ...(state.malformedProposal
        ? [{ id: "broken-proposal", kind: "proposal", payload: { id: "broken-proposal" } }]
        : []),
      ...state.sourceRecords,
      ...state.progressRecords,
      ...(state.sourceSelection
        ? [{ id: "source-selection", kind: "source_selection", payload: state.sourceSelection }]
        : []),
    ];
    return {
      sessionQuery: {
        data: state.snapshotMissing
          ? undefined
          : {
              schemaVersion: 1,
              sessionId: "session",
              courseId: "course",
              language: "en",
              status: "active",
              snapshotSequence: state.accepted ? 2 : 1,
              workspaceRevision: state.accepted ? 2 : 1,
              records,
              turns: state.turns,
              tasks: state.groupedReview
                ? [
                    {
                      taskId: "task-1",
                      requestId: "request-1",
                      kind: "edit",
                      status: "succeeded",
                      errorCode: null,
                      outputId: "content-proposal",
                    },
                    ...state.siblingTasks,
                    ...Array.from({ length: state.additionalRequestProposals }, (_, index) => ({
                      taskId: `lesson-task-${index}`,
                      requestId: "request-1",
                      kind: "lesson",
                      status: "succeeded",
                      errorCode: null,
                      outputId: `lesson-proposal-${index}`,
                    })),
                  ]
                : state.siblingTasks,
            },
        isError: state.snapshotMissing,
        error: state.snapshotMissing
          ? { isAxiosError: true, response: { status: 404, data: {} } }
          : null,
      },
      contextQuery: {
        data: { courseId: "course", title: "Smoke course", chapters: [] },
        refetch: async () => {
          state.contextRefetchCalls += 1;
          if (state.contextRefetchFails) throw new Error("context refresh failed");
          return { isError: false };
        },
      },
      commandMutation: {
        isPending: false,
        mutate: (command: Record<string, unknown>) => state.commandCalls.push(command),
        mutateAsync: async (command: Record<string, unknown>) => {
          state.commandCalls.push(command);
          if (command.action === "sources.select" && state.sourceSelectionFails) {
            throw new Error("source selection failed");
          }
          state.accepted = true;
          return { commandId: command.commandId, acceptedSequence: 2, workspaceRevision: 2 };
        },
      },
      refetchSnapshot: async () => {
        state.refetchCalls += 1;
        if (state.refetchFails) throw new Error("snapshot refresh failed");
      },
    };
  },
}));

vi.mock("~/api/mutations/useApplyCourseAuthoringProposals", () => ({
  useApplyCourseAuthoringProposals: (options: {
    onPreparing?: () => void;
    onSuccess?: (result: { exportId: string; status: "applied" }) => Promise<void>;
  }) => ({
    isPending: false,
    mutate: (input: Record<string, unknown>) => {
      state.applyCalls.push(input);
      options.onPreparing?.();
      if (!state.completeNextApplication) return;
      state.completeNextApplication = false;
      state.firstApplicationApplied = true;
      void options.onSuccess?.({ exportId: "export-1", status: "applied" });
    },
    mutateAsync: async (input: Record<string, unknown>) => {
      state.applyCalls.push(input);
      options.onPreparing?.();
      if (state.completeNextApplication) {
        state.completeNextApplication = false;
        state.firstApplicationApplied = true;
        await options.onSuccess?.({ exportId: "export-1", status: "applied" });
      }
      return { exportId: "export-1", status: "queued" };
    },
  }),
}));
vi.mock("~/api/mutations/useUploadCourseAuthoringSource", () => ({
  useUploadCourseAuthoringSource: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock("~/api/queries/useCourseAuthoringApplicationQuery", () => ({
  useCourseAuthoringApplicationQuery: (
    _courseId: string,
    _sessionId: string,
    exportId: string | null,
  ) => {
    state.applicationQueryCalls.push(exportId);
    return { data: state.applicationResult };
  },
}));
vi.mock("~/api/queries/useCourseAuthoringTurnHistoryQuery", () => ({
  useCourseAuthoringTurnHistoryQuery: () => ({
    data: undefined,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  }),
}));
vi.mock("./hooks/useCourseAuthoringSocket", () => ({
  useCourseAuthoringSocket: (options: {
    reconnectAttempt: number;
    session?: AuthoringSession;
    onEvent: (session: AuthoringSession, event: AuthoringEvent) => void;
  }) => {
    state.deliver = (event) => {
      if (options.session) options.onEvent(options.session, event);
    };
    state.reconnectAttempt = options.reconnectAttempt;
    return state.connection;
  },
}));
vi.mock("./hooks/useCourseAuthoringChat", () => ({
  useCourseAuthoringChat: () => ({
    messages: state.chatMessages,
    error: null,
    retryLatestRequest: vi.fn(),
    sendRequest: vi.fn(),
    stop: vi.fn(),
  }),
}));
const restoredHandoff = vi.hoisted(() =>
  vi.fn(() => ({
    data: {
      brief: "Teach forklift safety",
      history: [{ role: "user", text: "Include a forklift exercise" }],
    },
  })),
);
vi.mock("~/api/queries/liveCreators/useCourseHandoff", () => ({
  useCourseHandoff: restoredHandoff,
}));
vi.mock("~/modules/LiveCreators/CreatorHandoffHistory", () => ({
  CreatorHandoffHistory: ({ history }: { history?: { text: string }[] }) =>
    history?.map((turn) => <p key={turn.text}>{turn.text}</p>) ?? null,
}));
vi.mock("~/modules/AiPeople/PersonScope", () => ({
  PersonScope: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("~/api/queryClient", () => ({
  queryClient: { invalidateQueries: vi.fn(), setQueryData: vi.fn() },
}));
vi.mock("~/components/ui/use-toast", () => ({
  useToast: () => ({ toast: (input: Record<string, unknown>) => state.toastCalls.push(input) }),
}));
vi.mock("./components/CourseGenerationInteraction", () => ({
  CourseGenerationInteraction: ({
    composer,
    review,
    history,
  }: {
    composer: React.ReactNode;
    review: React.ReactNode;
    history: React.ReactNode;
  }) => (
    <>
      {composer}
      {review}
      {history}
    </>
  ),
}));
vi.mock("./components/AuthoringAssistantMessages", () => ({
  AuthoringAssistantMessages: ({
    chatMessages,
    onAnswerQuestion,
    proposalGroups,
    taskActivities,
  }: {
    chatMessages: AuthoringChatMessage[];
    onAnswerQuestion: (question: Record<string, unknown>, answer: string) => Promise<void>;
    proposalGroups?: Array<{ content: React.ReactNode }>;
    taskActivities?: Array<{ content: React.ReactNode; sequence?: number; taskId: string }>;
  }) => (
    <>
      <button
        type="button"
        onClick={() =>
          void onAnswerQuestion(
            {
              id: "web-question",
              taskId: "web-task",
              requestId: "web-request",
              revision: 1,
              capability: state.questionCapability,
            },
            state.questionAnswer,
          )
        }
      >
        Allow web question
      </button>
      {chatMessages.flatMap((message) =>
        message.parts.map((part) =>
          part.type === "data-authoringPart" && part.data.partKind === "text" ? (
            <p key={part.data.partId}>{part.data.text}</p>
          ) : null,
        ),
      )}
      {proposalGroups?.map((group) => group.content)}
      {state.renderWork &&
        taskActivities?.map((activity) => (
          <div
            key={activity.taskId}
            data-testid={activity.taskId}
            data-sequence={activity.sequence}
          >
            {activity.content}
          </div>
        ))}
    </>
  ),
}));
vi.mock("./components/ProposalGroupCard", async (importOriginal) => {
  const { ProposalGroup } = await importOriginal<typeof import("./components/ProposalGroupCard")>();
  return {
    ProposalGroup: (props: Parameters<typeof ProposalGroup>[0]) =>
      state.courseCreationDecision ? (
        <ProposalGroup {...props} />
      ) : (
        <button
          type="button"
          disabled={props.busy || props.generationPending}
          onClick={() => props.onReview?.()}
        >
          Review grouped changes
        </button>
      ),
  };
});

vi.mock("./components/ProposalReview", () => ({
  ProposalReview: ({
    proposals,
    onAccept,
    applicationStatusByProposalId,
  }: {
    proposals: Array<unknown>;
    onAccept: (proposal: unknown) => void;
    applicationStatusByProposalId?: Record<string, string>;
  }) => (
    <>
      <button type="button" onClick={() => onAccept(proposals[0])}>
        Accept content proposal
      </button>
      <span data-testid="application-status">
        {applicationStatusByProposalId?.["content-proposal"] ?? "pending"}
      </span>
    </>
  ),
}));

describe("CourseGenerationSession proposal decisions", () => {
  beforeEach(() => {
    state.connection = "live";
    state.snapshotMissing = false;
    state.reconnectAttempt = 0;
    state.proposalRevision = 1;
    state.questionCapability = "web_search";
    state.questionAnswer = "allow";
    state.assetRequests = [];
    state.accepted = false;
    state.outlineOnly = false;
    state.groupedReview = false;
    state.courseCreationDecision = null;
    state.siblingTasks = [];
    state.additionalRequestProposals = 0;
    state.malformedProposal = false;
    state.sourceSelectionFails = false;
    state.firstApplicationApplied = false;
    state.completeNextApplication = false;
    state.applyCalls = [];
    state.commandCalls = [];
    state.sourceRecords = [];
    state.progressRecords = [];
    state.sourceSelection = null;
    state.missingDependency = false;
    state.refetchCalls = 0;
    state.refetchFails = false;
    state.contextRefetchCalls = 0;
    state.contextRefetchFails = false;
    state.applicationResult = null;
    state.applicationQueryCalls = [];
    state.toastCalls = [];
    state.chatMessages = [];
    state.turns = [];
    state.renderWork = false;
    window.sessionStorage.clear();
  });

  it("shows a failed routing task in a pre-course conversation", () => {
    state.renderWork = true;
    state.siblingTasks = [
      {
        taskId: "failed-route",
        requestId: "draft-request",
        kind: "route",
        status: "failed",
        errorCode: null,
        outputId: null,
      },
    ];

    renderWith().render(
      <CourseGenerationSession
        courseId="draft"
        language="en"
        sessionId="session"
        embedded
        isDraft
      />,
    );

    const work = within(screen.getByTestId("request-draft-request-request"));
    expect(work.getByText(/Reading your request/)).toBeInTheDocument();
    expect(work.getByText("failed")).toBeInTheDocument();
  });

  it("removes draft actions during automatic creation and restores them on failure", () => {
    state.courseCreationDecision = "pending";
    state.groupedReview = true;
    state.outlineOnly = true;
    state.siblingTasks = [
      {
        taskId: "create-task",
        requestId: "request-1",
        kind: "edit",
        status: "succeeded",
        errorCode: null,
        outputId: null,
      },
    ];
    renderWith({ withQuery: true }).render(
      <CourseGenerationSession
        courseId="draft"
        language="en"
        sessionId="session"
        embedded
        isDraft
      />,
    );
    const createButton = () => screen.queryByRole("button", { name: "Create course" });
    expect(createButton()).toBeInTheDocument();
    const deliver = (type: string, sequence: number) =>
      act(() => {
        state.deliver?.({
          type,
          sequence,
          schemaVersion: 1,
          sessionId: "session",
          eventId: String(sequence),
          occurredAt: new Date().toISOString(),
          payload: { courseId: "draft" },
        });
      });
    deliver("autonomous.apply_requested", 2);
    expect(createButton()).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Creating your course");
    deliver("autonomous.apply_failed", 3);
    expect(createButton()).toBeInTheDocument();
  });

  it("keeps the created course in chat after the editor opens and the outline is approved", () => {
    state.courseCreationDecision = "pending";
    state.groupedReview = true;
    state.outlineOnly = true;
    state.siblingTasks = [
      {
        taskId: "create-task",
        requestId: "request-1",
        kind: "edit",
        status: "succeeded",
        errorCode: null,
        outputId: null,
      },
    ];
    const rendered = renderWith({ withQuery: true }).render(
      <CourseGenerationSession
        courseId="draft"
        language="en"
        sessionId="session"
        embedded
        isDraft
      />,
    );
    expect(screen.getByRole("button", { name: "Create course" })).toBeInTheDocument();

    state.courseCreationDecision = "applied";
    rendered.rerender(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    expect(screen.getByText("Course created")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Working safely" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create course" })).not.toBeInTheDocument();

    state.accepted = true;
    rendered.rerender(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    expect(screen.getByText("Approved", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("Course created")).toBeInTheDocument();
  });

  it("shows a request's web research and generation tasks in one live work group", async () => {
    const user = userEvent.setup();
    state.groupedReview = true;
    state.additionalRequestProposals = 2;
    state.renderWork = true;
    state.chatMessages = [
      {
        id: "research-message",
        role: "assistant",
        metadata: { requestId: "request-1" },
        parts: [
          {
            type: "data-authoringPart",
            data: {
              requestId: "request-1",
              messageId: "research-message",
              taskId: "research-task",
              partId: "research-part",
              partKind: "tool",
              status: "completed",
              firstSequence: 2,
              updatedSequence: 5,
              text: null,
              tool: {
                toolCallId: "web-search-1",
                toolName: "web_search",
                display: "Search the web",
                status: "completed",
                result: null,
              },
              artifact: null,
            },
          },
        ],
      },
    ];

    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    expect(screen.getAllByText("Live work")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: /Live work/ }));
    const research = screen.getByTestId("course-authoring-tool-web-search-1");
    const firstLesson = screen.getByText("Add lesson 0");
    expect(
      research.compareDocumentPosition(firstLesson) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText("Add lesson 1")).toBeInTheDocument();
  });

  it("retires only the applied task's review prompt before the final chat receipt and on replay", () => {
    state.groupedReview = true;
    state.accepted = true;
    state.additionalRequestProposals = 1;
    const notices = [
      { taskId: "task-1", suffix: "route:0", text: "Changing only the quiz title." },
      { taskId: "task-1", suffix: "completion", text: "Zmiany są gotowe do sprawdzenia." },
      { taskId: "lesson-task-0", suffix: "completion", text: "Review the next lesson." },
    ];
    state.chatMessages = [
      {
        id: "edit-message",
        role: "assistant",
        metadata: { requestId: "request-1" },
        parts: notices.map(({ taskId, suffix, text }, index) => ({
          type: "data-authoringPart" as const,
          data: {
            requestId: "request-1",
            messageId: "edit-message",
            taskId,
            partId: `assistant:${taskId}:${suffix}`,
            partKind: "text" as const,
            status: "completed" as const,
            firstSequence: index + 1,
            updatedSequence: index + 1,
            text,
            tool: null,
            artifact: null,
          },
        })),
      },
    ];
    const element = () => (
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />
    );
    const rendered = renderWith().render(element());
    expect(screen.getByText("Zmiany są gotowe do sprawdzenia.")).toBeInTheDocument();

    state.firstApplicationApplied = true;
    rendered.rerender(element());
    const expectConfirmed = () => {
      expect(screen.queryByText("Zmiany są gotowe do sprawdzenia.")).not.toBeInTheDocument();
      expect(screen.getByText("Changing only the quiz title.")).toBeInTheDocument();
      expect(screen.getByText("Review the next lesson.")).toBeInTheDocument();
    };
    expectConfirmed();
    rendered.unmount();
    renderWith().render(element());
    expectConfirmed();
  });

  it("clears stale detail reads after applying changes while another request can still run", async () => {
    const user = userEvent.setup();
    state.groupedReview = true;
    state.renderWork = true;
    window.sessionStorage.setItem(
      "course-authoring-application:course:session",
      JSON.stringify({ exportId: "export-1", proposalIds: ["content-proposal"] }),
    );
    state.applicationResult = { exportId: "export-1", status: "applied" };
    state.turns = [
      {
        requestId: "request-1",
        messageId: "turn-1",
        status: "completed",
        taskIds: ["task-1"],
        parts: [],
        firstSequence: 1,
        updatedSequence: 10,
      },
    ];
    state.siblingTasks = [
      {
        taskId: "active-task",
        requestId: "active-request",
        kind: "edit",
        status: "running",
        errorCode: null,
        outputId: null,
      },
    ];
    state.chatMessages = [
      { requestId: "request-1", taskId: "task-1", status: "started" },
      { requestId: "request-1", taskId: "task-1", status: "completed" },
      { requestId: "active-request", taskId: "active-task", status: "started" },
      { requestId: "request-1", taskId: null, status: "started" },
    ].map(({ requestId, taskId, status }, index) => {
      const partId = `read-${index}`;
      return {
        id: partId,
        role: "assistant",
        metadata: { requestId },
        parts: [
          {
            type: "data-authoringPart",
            data: {
              requestId,
              messageId: partId,
              taskId,
              partId,
              partKind: "tool",
              status: status === "started" ? "started" : "completed",
              firstSequence: index + 2,
              updatedSequence: index + 2,
              text: null,
              tool: {
                toolCallId: partId,
                toolName: "read_course_context",
                display: "Read course context",
                status: status === "started" ? "started" : "completed",
                result: null,
              },
              artifact: null,
            },
          },
        ],
      };
    });

    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    const completed = within(screen.getByTestId("request-request-1-request"));
    const running = within(screen.getByTestId("request-active-request-request"));
    await waitFor(() =>
      expect(screen.getByTestId("application-status")).toHaveTextContent("applied"),
    );
    expect(completed.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(running.getByRole("progressbar")).toBeInTheDocument();

    await user.click(completed.getByRole("button", { name: /Live work/ }));
    expect(completed.queryByTestId("course-authoring-tool-read-0")).not.toBeInTheDocument();
    expect(completed.getByTestId("course-authoring-tool-read-1")).toBeInTheDocument();
    expect(completed.queryByTestId("course-authoring-tool-read-3")).not.toBeInTheDocument();
  });

  it("restores chapter grouping from durable lesson metadata in the snapshot", async () => {
    const user = userEvent.setup();
    state.groupedReview = true;
    state.additionalRequestProposals = 2;
    state.renderWork = true;
    state.progressRecords = [0, 1].map((index) => ({
      id: `queued-lesson-${index}`,
      kind: "task.queued",
      payload: {
        sequence: index + 3,
        taskId: `lesson-task-${index}`,
        requestId: "request-1",
        workProgress: {
          stage: "lesson_generation",
          chapterId: "chapter-1",
          chapterTitle: "Getting started",
          lessonTitle: `Lesson ${index}`,
        },
      },
    }));

    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    await user.click(screen.getByRole("button", { name: /Live work/ }));
    expect(screen.getByText("Getting started")).toBeInTheDocument();
    expect(screen.getByText("2 of 2 lessons complete")).toBeInTheDocument();
    expect(screen.getByText("2 of 2 lessons complete in this chapter")).toBeInTheDocument();
  });

  it("places lesson work immediately after the outline, before later lesson proposals", () => {
    state.groupedReview = true;
    state.outlineOnly = true;
    state.additionalRequestProposals = 1;
    state.renderWork = true;
    state.chatMessages = [
      {
        id: "proposal-message",
        role: "assistant",
        metadata: { requestId: "request-1" },
        parts: [
          ...[
            { taskId: "task-1", partId: "outline-part", firstSequence: 5 },
            { taskId: "lesson-task-0", partId: "lesson-part", firstSequence: 10 },
          ].map(({ taskId, partId, firstSequence }) => ({
            type: "data-authoringPart" as const,
            data: {
              requestId: "request-1",
              messageId: "proposal-message",
              taskId,
              partId,
              partKind: "proposal" as const,
              status: "completed" as const,
              firstSequence,
              updatedSequence: firstSequence,
              text: null,
              tool: null,
              artifact: null,
            },
          })),
        ],
      },
    ];

    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    expect(screen.getByTestId("request-request-1-lessons")).toHaveAttribute("data-sequence", "5.5");
  });

  it("resumes the durable application status cursor after a reload", () => {
    window.sessionStorage.setItem(
      "course-authoring-application:course:session",
      JSON.stringify({ exportId: "pending-export", proposalIds: ["content-proposal"] }),
    );

    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    expect(state.applicationQueryCalls).toContain("pending-export");
  });

  it("refreshes the snapshot for malformed display records without showing a refresh banner", async () => {
    state.malformedProposal = true;
    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    await waitFor(() => expect(state.refetchCalls).toBe(1));
    expect(screen.queryByText(/Some saved updates cannot be displayed/)).not.toBeInTheDocument();
  });

  it("retains a confirmed Core receipt while the authoring projection still says pending", async () => {
    window.sessionStorage.setItem(
      "course-authoring-application:course:session",
      JSON.stringify({ exportId: "export-1", proposalIds: ["content-proposal"] }),
    );
    state.applicationResult = { exportId: "export-1", status: "applied" };
    const rendered = renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    await waitFor(() =>
      expect(screen.getByTestId("application-status")).toHaveTextContent("applied"),
    );
    expect(
      JSON.parse(
        window.sessionStorage.getItem("course-authoring-application:course:session") ?? "null",
      ),
    ).toMatchObject({
      confirmed: true,
      proposalIds: ["content-proposal"],
    });

    rendered.unmount();
    state.applicationResult = null;
    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    expect(screen.getByTestId("application-status")).toHaveTextContent("applied");
  });

  it("applies a content proposal after its individual review decision", async () => {
    const user = userEvent.setup();
    const rendered = renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    await user.click(screen.getByRole("button", { name: "Accept content proposal" }));
    expect(state.commandCalls).toHaveLength(1);
    expect(state.commandCalls[0]).toMatchObject({
      action: "proposal.accept",
      targetId: "content-proposal",
    });
    await waitFor(() => expect(state.applyCalls).toHaveLength(1));
    expect(state.applyCalls[0]).toMatchObject({ proposalIds: ["content-proposal"] });

    rendered.rerender(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    await waitFor(() => expect(state.applyCalls).toHaveLength(1));
    expect(rendered).toBeTruthy();
  });

  it.each([
    [false, false, false, false],
    [true, false, false, false],
    [true, true, false, false],
    [false, false, true, false],
    [true, false, false, true],
  ])(
    "passes current optional image choices to Apply (grouped: %s, restored: %s, reopened: %s)",
    async (grouped, restored, reopened, waiting) => {
      state.groupedReview = true;
      state.renderWork = true;
      const request: AssetRequestView = {
        assetId: "optional-image",
        operationId: "lesson-operation",
        purpose: "diagram",
        required: false,
        altText: "Optional diagram",
        source: { type: "generated", content: "Diagram", visualQuery: "diagram" },
      };
      state.assetRequests = [request];
      state.siblingTasks = [
        {
          taskId: "image-task",
          requestId: "request-1",
          kind: "asset",
          status: waiting ? "waiting_author" : "failed",
          errorCode: null,
          outputId: null,
        },
      ];
      state.progressRecords = [
        {
          id: "image-record",
          kind: "asset_task",
          payload: { taskId: "image-task", parentTaskId: "task-1", request },
        },
      ];
      const onPreviewProposalInCurriculum = vi.fn();
      const user = userEvent.setup();
      const rendered = renderWith().render(
        <CourseGenerationSession
          courseId="course"
          language="en"
          sessionId="session"
          embedded
          onPreviewProposalInCurriculum={onPreviewProposalInCurriculum}
        />,
      );
      let actions: CurriculumPreviewActions | undefined;
      if (waiting) await user.click(screen.getByRole("button", { name: "Skip image" }));
      if (grouped) {
        await user.click(screen.getByRole("button", { name: "Review grouped changes" }));
        actions = onPreviewProposalInCurriculum.mock.calls[0][1];
      }
      if (!waiting) await user.click(screen.getByRole("button", { name: "Skip image" }));
      expect(screen.queryByRole("button", { name: "Skip image" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Undo skip" })).toBeVisible();
      if (restored) await user.click(screen.getByRole("button", { name: "Undo skip" }));
      if (reopened) {
        rendered.unmount();
        renderWith().render(
          <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
        );
        expect(screen.queryByRole("button", { name: "Skip image" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Undo skip" })).toBeVisible();
      }
      if (grouped) {
        await act(async () => {
          await actions?.applyReview?.({
            acceptedProposalIds: ["content-proposal"],
            rejectedProposalIds: [],
            acknowledgeAssessmentChanges: false,
          });
        });
      } else {
        await user.click(screen.getByRole("button", { name: "Accept content proposal" }));
      }
      await waitFor(() => expect(state.applyCalls).toHaveLength(1));
      expect(state.applyCalls[0]).toMatchObject({
        proposalIds: ["content-proposal"],
        omitOptionalAssetIds: restored ? [] : ["optional-image"],
      });
    },
  );

  it("accepts an outline for continued generation without native course application", async () => {
    state.outlineOnly = true;
    const user = userEvent.setup();
    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    await user.click(screen.getByRole("button", { name: "Accept content proposal" }));

    expect(state.commandCalls).toHaveLength(1);
    expect(state.commandCalls[0]).toMatchObject({
      action: "proposal.accept",
      targetId: "content-proposal",
    });
    expect(state.applyCalls).toHaveLength(0);
  });

  it("refreshes once and opens incomplete grouped content for inspection without applying", async () => {
    state.groupedReview = true;
    state.missingDependency = true;
    const onPreviewProposalInCurriculum = vi.fn();
    renderWith().render(
      <CourseGenerationSession
        courseId="course"
        language="en"
        sessionId="session"
        embedded
        onPreviewProposalInCurriculum={onPreviewProposalInCurriculum}
      />,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Review grouped changes" }));
    await waitFor(() => expect(onPreviewProposalInCurriculum).toHaveBeenCalledOnce());
    expect(state.refetchCalls).toBe(1);
    expect(onPreviewProposalInCurriculum.mock.calls[0][0]).toMatchObject({
      missingDependencies: [
        { operationId: "lesson-operation", dependencyId: "missing-chapter-operation" },
      ],
    });
    expect(state.applyCalls).toHaveLength(0);
    expect(state.toastCalls).toHaveLength(0);
  });

  it.each(["running", "failed", "succeeded"])(
    "opens podcast review with a %s asset and applies only when audio is ready",
    async (status) => {
      state.groupedReview = true;
      state.renderWork = true;
      const podcast: AssetRequestView = {
        assetId: "podcast",
        operationId: "lesson-operation",
        purpose: "podcast",
        required: true,
        altText: "Lesson discussion",
        source: { type: "podcast", content: "Explore the trade-off" },
      };
      state.assetRequests = [podcast];
      state.siblingTasks = [
        {
          taskId: "podcast-task",
          requestId: "request-1",
          kind: "asset",
          status,
          errorCode: null,
          outputId: null,
        },
      ];
      state.progressRecords = [
        {
          id: "podcast-record",
          kind: "asset_task",
          payload: { taskId: "podcast-task", parentTaskId: "task-1", request: podcast },
        },
        ...(status === "succeeded"
          ? [
              {
                id: "podcast:1",
                kind: "asset",
                payload: { status: "ready", manifest: { assetId: "podcast" } },
              },
            ]
          : []),
      ];
      const onPreviewProposalInCurriculum = vi.fn();
      renderWith().render(
        <CourseGenerationSession
          courseId="course"
          language="en"
          sessionId="session"
          embedded
          onPreviewProposalInCurriculum={onPreviewProposalInCurriculum}
        />,
      );

      if (status === "running") {
        expect(screen.getByText("Creating a podcast…")).toBeInTheDocument();
        expect(screen.queryByText("Creating a visual…")).not.toBeInTheDocument();
      }

      const review = screen.getByRole("button", { name: "Review grouped changes" });
      expect(review).toBeEnabled();
      await userEvent.setup().click(review);
      expect(onPreviewProposalInCurriculum).toHaveBeenCalledWith(
        expect.objectContaining({
          mediaAssets: [
            {
              assetId: "podcast",
              operationId: "lesson-operation",
              altText: "Lesson discussion",
              purpose: "podcast",
              required: true,
            },
          ],
        }),
        expect.any(Object),
      );
      const actions = onPreviewProposalInCurriculum.mock.calls[0][1] as CurriculumPreviewActions;
      const selection = {
        acceptedProposalIds: ["content-proposal"],
        rejectedProposalIds: [],
        acknowledgeAssessmentChanges: false,
      };
      if (status === "succeeded") {
        await act(async () => {
          await actions.applyReview?.(selection);
        });
        expect(state.applyCalls[0]).toMatchObject({
          proposalIds: ["content-proposal"],
          omitOptionalAssetIds: [],
        });
      } else {
        await expect(actions.applyReview?.(selection)).rejects.toThrow();
        expect(state.applyCalls).toHaveLength(0);
        if (status === "failed") {
          await act(async () => {
            await actions.retryPodcast?.("podcast");
          });
          expect(state.commandCalls).toContainEqual(
            expect.objectContaining({
              action: "task.retry",
              targetId: "podcast-task",
            }),
          );
        }
      }
    },
  );

  it("opens later grouped review after an earlier application reaches applied", async () => {
    state.groupedReview = true;
    state.applicationResult = { exportId: "earlier-export", status: "applied" };
    const onPreviewProposalInCurriculum = vi.fn();
    const user = userEvent.setup();
    renderWith().render(
      <CourseGenerationSession
        courseId="course"
        language="en"
        sessionId="session"
        embedded
        onPreviewProposalInCurriculum={onPreviewProposalInCurriculum}
      />,
    );

    const reviewButton = await screen.findByRole("button", { name: "Review grouped changes" });
    expect(reviewButton).toBeEnabled();
    await user.click(reviewButton);
    expect(onPreviewProposalInCurriculum).toHaveBeenCalledWith(
      expect.objectContaining({ proposalIds: ["content-proposal"] }),
      expect.objectContaining({
        applyReview: expect.any(Function),
        refineBatch: expect.any(Function),
      }),
    );
  });

  it("shows one review entry for every proposal produced by the same turn", async () => {
    state.groupedReview = true;
    state.additionalRequestProposals = 6;
    const onPreviewProposalInCurriculum = vi.fn();
    const user = userEvent.setup();
    renderWith().render(
      <CourseGenerationSession
        courseId="course"
        language="en"
        sessionId="session"
        embedded
        onPreviewProposalInCurriculum={onPreviewProposalInCurriculum}
      />,
    );

    const reviewButtons = await screen.findAllByRole("button", {
      name: "Review grouped changes",
    });
    expect(reviewButtons).toHaveLength(1);
    await user.click(reviewButtons[0]);
    expect(onPreviewProposalInCurriculum).toHaveBeenCalledWith(
      expect.objectContaining({
        proposalIds: [
          "content-proposal",
          ...Array.from({ length: 6 }, (_, index) => `lesson-proposal-${index}`),
        ],
      }),
      expect.any(Object),
    );
  });

  it.each(["queued", "running", "waiting_dependencies"])(
    "keeps completed grouped proposals out of review while a sibling is %s",
    async (status) => {
      state.groupedReview = true;
      state.siblingTasks = [
        {
          taskId: "asset",
          requestId: "request-1",
          kind: "asset",
          status,
          errorCode: null,
          outputId: null,
        },
      ];
      renderWith().render(
        <CourseGenerationSession
          courseId="course"
          language="en"
          sessionId="session"
          embedded
          onPreviewProposalInCurriculum={vi.fn()}
        />,
      );
      expect(await screen.findByRole("button", { name: "Review grouped changes" })).toBeDisabled();
    },
  );

  it("allows saved review after sibling failure, but prevents stale preview application when new work resumes", async () => {
    const user = userEvent.setup();
    state.groupedReview = true;
    state.siblingTasks = [
      {
        taskId: "failed",
        requestId: "request-1",
        kind: "lesson",
        status: "failed",
        errorCode: null,
        outputId: null,
      },
    ];
    const preview = vi.fn();
    const element = () => (
      <CourseGenerationSession
        courseId="course"
        language="en"
        sessionId="session"
        embedded
        onPreviewProposalInCurriculum={preview}
      />
    );
    const rendered = renderWith().render(element());
    await user.click(await screen.findByRole("button", { name: "Review grouped changes" }));
    const actions = preview.mock.calls[0]?.[1] as {
      applyReview: (decision: {
        acceptedProposalIds: string[];
        rejectedProposalIds: string[];
        acknowledgeAssessmentChanges: boolean;
      }) => Promise<void>;
    };
    state.siblingTasks = [
      {
        taskId: "new-asset",
        requestId: "request-1",
        kind: "asset",
        status: "queued",
        errorCode: null,
        outputId: null,
      },
    ];
    rendered.rerender(element());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Review grouped changes" })).toBeDisabled(),
    );
    await expect(
      actions.applyReview({
        acceptedProposalIds: ["content-proposal"],
        rejectedProposalIds: [],
        acknowledgeAssessmentChanges: false,
      }),
    ).rejects.toThrow();
    expect(state.applyCalls).toHaveLength(0);
    expect(state.commandCalls).toHaveLength(0);
  });

  it("retries an open review using the current accepted decision without accepting twice", async () => {
    state.groupedReview = true;
    const preview = vi.fn();
    const element = () => (
      <CourseGenerationSession
        courseId="course"
        language="en"
        sessionId="session"
        embedded
        onPreviewProposalInCurriculum={preview}
      />
    );
    const rendered = renderWith().render(element());
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Review grouped changes" }));
    const actions = preview.mock.calls[0]?.[1] as CurriculumPreviewActions;
    state.accepted = true;
    rendered.rerender(element());
    await act(async () => {
      await actions.applyReview?.({
        acceptedProposalIds: ["content-proposal"],
        rejectedProposalIds: [],
        acknowledgeAssessmentChanges: false,
      });
    });
    expect(state.commandCalls).toHaveLength(0);
    expect(state.applyCalls).toHaveLength(1);
  });

  it("requires another review when an open preview's proposal revision changes", async () => {
    state.groupedReview = true;
    const preview = vi.fn();
    const element = () => (
      <CourseGenerationSession
        courseId="course"
        language="en"
        sessionId="session"
        embedded
        onPreviewProposalInCurriculum={preview}
      />
    );
    const rendered = renderWith().render(element());
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Review grouped changes" }));
    const actions = preview.mock.calls[0]?.[1] as CurriculumPreviewActions;
    state.proposalRevision = 2;
    rendered.rerender(element());
    await expect(
      actions.applyReview?.({
        acceptedProposalIds: ["content-proposal"],
        rejectedProposalIds: [],
        acknowledgeAssessmentChanges: false,
      }),
    ).rejects.toThrow();
    expect(state.commandCalls).toHaveLength(0);
    expect(state.applyCalls).toHaveLength(0);
  });

  it("submits staged proposal feedback in one batch command with revision fencing", async () => {
    state.groupedReview = true;
    state.applicationResult = { exportId: "earlier-export", status: "applied" };
    const onPreviewProposalInCurriculum = vi.fn();
    const user = userEvent.setup();
    renderWith().render(
      <CourseGenerationSession
        courseId="course"
        language="en"
        sessionId="session"
        embedded
        onPreviewProposalInCurriculum={onPreviewProposalInCurriculum}
      />,
    );

    await user.click(await screen.findByRole("button", { name: "Review grouped changes" }));
    const actions = onPreviewProposalInCurriculum.mock.calls[0]?.[1] as {
      refineBatch: (feedbacks: Array<{ proposalId: string; feedback: string }>) => Promise<void>;
    };
    await actions.refineBatch([
      { proposalId: "content-proposal", feedback: "Keep the practical example" },
    ]);

    expect(state.commandCalls).toHaveLength(1);
    expect(state.commandCalls[0]).toMatchObject({
      action: "proposal.regenerate.batch",
      regenerations: [
        {
          targetId: "content-proposal",
          expectedRevision: 1,
          feedback: "Keep the practical example",
        },
      ],
    });
  });

  it("withdraws an approved outline with request discard instead of silently skipping it", async () => {
    state.groupedReview = true;
    state.outlineOnly = true;
    state.accepted = true;
    const onPreviewProposalInCurriculum = vi.fn();
    renderWith().render(
      <CourseGenerationSession
        courseId="course"
        language="en"
        sessionId="session"
        embedded
        onPreviewProposalInCurriculum={onPreviewProposalInCurriculum}
      />,
    );
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Review grouped changes" }));
    const actions = onPreviewProposalInCurriculum.mock.calls[0]?.[1] as {
      applyReview: (review: {
        acceptedProposalIds: string[];
        rejectedProposalIds: string[];
      }) => Promise<void>;
    };
    await actions.applyReview({
      acceptedProposalIds: [],
      rejectedProposalIds: ["content-proposal"],
    });
    expect(state.commandCalls).toHaveLength(1);
    expect(state.commandCalls[0]).toMatchObject({
      action: "request.discard",
      targetId: "request-1",
    });
    expect(state.applyCalls).toHaveLength(0);
  });

  it("answers a web permission request before saving the preference with a fresh policy", async () => {
    const user = userEvent.setup();
    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    await user.click(screen.getByRole("button", { name: "Allow web question" }));

    await waitFor(() => expect(state.commandCalls).toHaveLength(2));
    expect(state.commandCalls[0]).toMatchObject({
      action: "question.answer",
      targetId: "web-task",
      answer: "allow",
    });
    expect(state.commandCalls[1]).toMatchObject({
      action: "sources.select",
      sourcePolicy: { webEnabled: true, generalKnowledgeEnabled: true },
    });
  });

  it.each(["allow", "deny"])(
    "persists deep research only after an allowed answer: %s",
    async (answer) => {
      state.questionCapability = "deep_research";
      state.questionAnswer = answer;
      const user = userEvent.setup();
      renderWith().render(
        <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
      );
      await user.click(screen.getByRole("button", { name: "Allow web question" }));
      await waitFor(() => expect(state.commandCalls).toHaveLength(answer === "allow" ? 2 : 1));
      expect(state.commandCalls[0]).toMatchObject({ action: "question.answer", answer });
      if (answer === "allow") {
        expect(state.commandCalls[1]).toMatchObject({
          action: "sources.select",
          sourcePolicy: { webEnabled: true, researchDepth: "deep", generalKnowledgeEnabled: true },
        });
      }
    },
  );

  it("keeps attachment OCR on the chip without failed status or live agent work", () => {
    state.renderWork = true;
    state.sourceRecords = [
      {
        id: "image-record",
        kind: "source",
        payload: {
          sourceVersionId: "image-source",
          taskId: "image-ingest",
          filename: "cover.jpg",
          mediaType: "image/jpeg",
          status: "partial",
          vision: { total: 1, pending: 1 },
          sections: [{ id: "image", kind: "visual", sequence: 0, status: "unprocessed" }],
        },
      },
    ];
    state.sourceSelection = {
      sourceVersionIds: ["image-source"],
      webEnabled: false,
      generalKnowledgeEnabled: false,
      researchDepth: "standard",
      requiredSectionIds: [],
      excludedSectionIds: [],
    };
    state.siblingTasks = [
      {
        taskId: "image-ingest",
        requestId: "image-upload",
        kind: "source",
        status: "succeeded",
        errorCode: null,
        outputId: null,
      },
      {
        taskId: "image-vision",
        requestId: "image-upload",
        kind: "source_vision",
        phase: "source_working",
        status: "running",
        errorCode: null,
        outputId: null,
      },
    ];
    const view = renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    const chips = screen.getByTestId("course-authoring-composer-attachments");
    expect(within(chips).getByText("Processing")).toBeVisible();
    expect(within(chips).queryByText("Failed")).not.toBeInTheDocument();
    expect(screen.queryByText("Live work")).not.toBeInTheDocument();
    expect(screen.queryByText("Searching sources…")).not.toBeInTheDocument();

    state.sourceRecords[0].payload = {
      ...state.sourceRecords[0].payload,
      status: "ready",
      vision: { total: 1, pending: 0 },
      sections: [{ id: "image", kind: "visual", sequence: 0, status: "ready" }],
    };
    state.siblingTasks = state.siblingTasks.map((task) => ({ ...task, status: "succeeded" }));
    view.rerender(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    expect(screen.queryByText("Processing")).not.toBeInTheDocument();
    expect(screen.queryByText("Failed")).not.toBeInTheDocument();
    expect(screen.queryByText("Live work")).not.toBeInTheDocument();
    expect(screen.queryByText("Searching sources…")).not.toBeInTheDocument();
  });

  it("does not auto-select a removed source when the session inventory changes", async () => {
    state.sourceRecords = [
      {
        id: "source-record-1",
        kind: "source",
        payload: {
          sourceVersionId: "source-1",
          filename: "guide.pdf",
          status: "failed",
          sections: [],
        },
      },
    ];
    state.sourceSelection = {
      sourceVersionIds: ["source-1"],
      webEnabled: false,
      generalKnowledgeEnabled: true,
      researchDepth: "standard",
      requiredSectionIds: [],
      excludedSectionIds: [],
    };
    const rendered = renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Remove attachment guide.pdf" }));
    expect(state.commandCalls).toHaveLength(1);
    expect(state.commandCalls[0]).toMatchObject({
      action: "sources.select",
      sourcePolicy: { sourceVersionIds: [] },
    });

    state.sourceRecords = [
      ...state.sourceRecords,
      {
        id: "source-record-2",
        kind: "source",
        payload: {
          sourceVersionId: "source-2",
          filename: "new-guide.pdf",
          status: "ready",
          sections: [],
        },
      },
    ];
    rendered.rerender(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    expect(state.commandCalls).toHaveLength(1);
  });

  it("restores a historical Apply language failure without replaying its error toast", async () => {
    state.applicationResult = {
      exportId: "historical-export",
      status: "failed",
      reason: "adminCourseView.toast.languageNotSupported",
    };
    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    await waitFor(() => expect(state.applicationQueryCalls.length).toBeGreaterThan(0));
    expect(state.toastCalls.filter((call) => call.variant === "destructive")).toEqual([]);
  });

  it("still announces a language failure when an observed active Apply attempt fails", async () => {
    state.applicationResult = { exportId: "active-export", status: "queued" };
    const rendered = renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    state.applicationResult = {
      exportId: "active-export",
      status: "failed",
      reason: "adminCourseView.toast.languageNotSupported",
    };
    rendered.rerender(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    await waitFor(() =>
      expect(state.toastCalls.filter((call) => call.variant === "destructive")).toHaveLength(1),
    );
  });

  it("refreshes native authoring context without rereading the session after Apply", async () => {
    state.applicationResult = { exportId: "export-context-refresh", status: "applied" };

    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    await waitFor(() => expect(state.contextRefetchCalls).toBe(1));
    expect(state.refetchCalls).toBe(0);
  });

  it("refreshes the curriculum after an unattended application appears in a restored session", async () => {
    state.progressRecords = [
      {
        id: "application-record",
        kind: "application",
        payload: { exportId: "autonomous-export", status: "applied" },
      },
    ];

    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    await waitFor(() => expect(state.contextRefetchCalls).toBe(1));
    expect(state.refetchCalls).toBe(0);
  });

  it("keeps a confirmed application complete when authoring-context refresh fails", async () => {
    state.applicationResult = { exportId: "export-context-refresh-error", status: "applied" };
    state.contextRefetchFails = true;

    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );

    await waitFor(() =>
      expect(state.toastCalls).toContainEqual({
        description: "Changes were applied. Refresh the course if they are not visible yet.",
      }),
    );
  });
  it("retries the existing session without resubmitting a generation command", async () => {
    state.connection = "offline";
    renderWith().render(
      <CourseGenerationSession courseId="course-1" language="en" sessionId="session-1" embedded />,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Reconnect" }));
    expect(state.reconnectAttempt).toBe(1);
    expect(state.commandCalls).toEqual([]);
  });

  it.each(["permission_revoked", "session_unavailable"] as const)(
    "hides cached generation content when connection is %s",
    (connection) => {
      state.connection = connection;
      renderWith().render(
        <CourseGenerationSession
          courseId="course-1"
          language="en"
          sessionId="session-1"
          embedded
        />,
      );
      expect(screen.queryByTestId("course-authoring-brief-input")).toBeNull();
      expect(screen.queryByRole("button", { name: "Reconnect" })).toBeNull();
      expect(screen.queryByText("Reconnecting. Your work is saved.")).toBeNull();
      expect(screen.getByRole("status")).toBeInTheDocument();
    },
  );
  it("shows an unavailable message when the initial snapshot is already missing", () => {
    state.snapshotMissing = true;
    renderWith().render(
      <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "This course generation session is no longer available.",
    );
    expect(state.commandCalls).toEqual([]);
  });

  it("restores the authenticated conversation inside an attached course drawer", async () => {
    const original = window.location.href;
    try {
      window.history.replaceState(
        null,
        "",
        "?handoffSessionId=session&handoffThreadId=thread&handoffMessageId=anchor",
      );
      renderWith({ withQuery: true }).render(
        <CourseGenerationSession courseId="course" language="en" sessionId="session" embedded />,
      );
      expect(await screen.findByText("Include a forklift exercise")).toBeVisible();
      expect(restoredHandoff).toHaveBeenCalledWith("thread", "anchor");
    } finally {
      window.history.replaceState(null, "", original);
    }
  });
});
