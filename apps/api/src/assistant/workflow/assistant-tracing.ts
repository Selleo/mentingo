import { createHash } from "node:crypto";

import {
  propagateAttributes,
  startActiveObservation,
  startObservation,
  updateActiveObservation,
} from "@langfuse/tracing";

import { ASSISTANT_MESSAGE_STATUSES } from "@repo/shared";

import type { AssistantMessage, AssistantRun } from "../assistant.types";
import type { AssistantWorkflowInput } from "./assistant-workflow.types";

export function assistantTraceParent(input: AssistantWorkflowInput) {
  const digest = createHash("sha256")
    .update(`assistant-trace:${input.tenantId}:${input.runId}`)
    .digest("hex");
  return (
    input.trace ?? { traceId: digest.slice(0, 32), spanId: digest.slice(32, 48), traceFlags: 1 }
  );
}

function attributes(input: AssistantWorkflowInput) {
  return {
    asBaggage: true,
    sessionId: input.threadId,
    metadata: { tenantId: input.tenantId, assistantRunId: input.runId },
  };
}

export function startAssistantRunTrace(input: AssistantWorkflowInput) {
  return propagateAttributes(attributes(input), () =>
    startObservation(
      "core-assistant-run",
      {},
      {
        asType: "agent",
        parentSpanContext: assistantTraceParent(input),
      },
    ),
  );
}

export function withAssistantTrace<T>(
  input: AssistantWorkflowInput,
  name: string,
  operation: () => PromiseLike<T>,
): Promise<T> {
  return startActiveObservation(
    name,
    async () => await propagateAttributes(attributes(input), operation),
    {
      parentSpanContext: assistantTraceParent(input),
    },
  );
}

export function traceAssistantPersonRefs(refs: string[]) {
  if (refs.length)
    updateActiveObservation({
      metadata: { personRefs: refs.filter((ref) => /^@person_[1-9][0-9]*$/.test(ref)) },
    });
}

/** Emit the durable user submission or final visible reply, skipping streaming checkpoints. */
export function traceAssistantTranscript(run: AssistantRun, message: AssistantMessage) {
  if (process.env.LANGFUSE_TRANSCRIPT_ENABLED !== "true" || !message.text.trim()) return;
  if (
    message.role === "assistant" &&
    (message.status === ASSISTANT_MESSAGE_STATUSES.PENDING ||
      message.status === ASSISTANT_MESSAGE_STATUSES.RUNNING)
  )
    return;
  const input = { tenantId: run.tenantId, runId: run.id, threadId: run.threadId };
  const entry = { role: message.role, content: message.text };
  propagateAttributes(attributes(input), () =>
    startObservation(
      "core-assistant.message",
      {
        ...(message.role === "user" ? { input: entry } : { output: entry }),
        metadata: { messageId: message.id, messageStatus: message.status },
      },
      { asType: "span", parentSpanContext: assistantTraceParent(input) },
    ).end(),
  );
}
