import { propagateAttributes, startObservation } from "@langfuse/tracing";
import { ASSISTANT_MESSAGE_STATUSES } from "@repo/shared";

import { traceAssistantTranscript } from "./assistant-tracing";

import type { AssistantMessage, AssistantRun } from "../assistant.types";

jest.mock("@langfuse/tracing", () => ({
  propagateAttributes: jest.fn((_attributes, operation) => operation()),
  startObservation: jest.fn(() => ({ end: jest.fn() })),
}));

const run = { id: "run", tenantId: "tenant", threadId: "thread" } as AssistantRun;
const message = (role: "user" | "assistant", status: AssistantMessage["status"], text: string) =>
  ({ id: "message", role, status, text }) as AssistantMessage;
afterEach(() => jest.clearAllMocks());

it("emits only submitted or terminal text in the run trace and thread", () => {
  traceAssistantTranscript(run, message("user", ASSISTANT_MESSAGE_STATUSES.COMPLETE, "question"));
  traceAssistantTranscript(
    run,
    message("assistant", ASSISTANT_MESSAGE_STATUSES.RUNNING, "partial"),
  );
  traceAssistantTranscript(
    run,
    message("assistant", ASSISTANT_MESSAGE_STATUSES.COMPLETE, "answer"),
  );
  traceAssistantTranscript(run, message("assistant", ASSISTANT_MESSAGE_STATUSES.FAILED, " \n"));
  expect(startObservation).toHaveBeenCalledTimes(2);
  expect(startObservation).toHaveBeenNthCalledWith(
    1,
    "core-assistant.message",
    expect.objectContaining({ input: { role: "user", content: "question" } }),
    expect.anything(),
  );
  expect(startObservation).toHaveBeenNthCalledWith(
    2,
    "core-assistant.message",
    expect.objectContaining({ output: { role: "assistant", content: "answer" } }),
    expect.anything(),
  );
  expect(propagateAttributes).toHaveBeenCalledWith(
    expect.objectContaining({ sessionId: "thread" }),
    expect.any(Function),
  );
});
