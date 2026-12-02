import {
  ASSISTANT_CREATOR_DOMAINS,
  ASSISTANT_OUTCOME_KINDS,
  ASSISTANT_OUTCOME_VALIDATION_CODES,
} from "@repo/shared";

import type {
  AssistantOutcome,
  AssistantOutcomeEvidence,
  AssistantOutcomeValidation,
} from "./assistant-outcome.types";

/** One evidence policy for proposed final replies, streaming checkpoints and durable completion. */
export function validateAssistantOutcome(
  outcome: AssistantOutcome,
  evidence: AssistantOutcomeEvidence,
): AssistantOutcomeValidation {
  if (
    outcome.creatorAction &&
    (outcome.kind !== ASSISTANT_OUTCOME_KINDS.CONVERSATION ||
      outcome.requiresReadableContent ||
      !isCreatorAction(outcome.creatorAction))
  ) {
    return {
      accepted: false,
      code: ASSISTANT_OUTCOME_VALIDATION_CODES.CREATOR_UNAVAILABLE,
      feedback: "Choose an offered creator and provide a non-empty editable brief.",
    };
  }
  if (!outcome.text.trim()) {
    return {
      accepted: false,
      code: ASSISTANT_OUTCOME_VALIDATION_CODES.EMPTY_RESPONSE,
      feedback: "Provide a nonempty reply before calling respond again.",
    };
  }
  if (outcome.kind === ASSISTANT_OUTCOME_KINDS.ANSWER && !evidence.successfulToolCalls) {
    return {
      accepted: false,
      code: ASSISTANT_OUTCOME_VALIDATION_CODES.NO_VERIFIED_EVIDENCE,
      feedback:
        "No authoritative read has completed. For greetings, general help or a clarifying question without product claims, call respond again with kind=conversation. For factual product answers, use the available read tools first, then propose an answer supported by their results. Do not reclassify factual claims as conversation.",
    };
  }
  if (outcome.requiresReadableContent && !evidence.readableToolCalls) {
    return {
      accepted: false,
      code: ASSISTANT_OUTCOME_VALIDATION_CODES.NO_READABLE_EVIDENCE,
      feedback:
        "Only metadata is available. Fetch the readable lesson, article, news or Q&A body before summarizing or explaining its content. Otherwise clearly report what is unavailable without inventing a summary, then propose an appropriately scoped reply.",
    };
  }
  return { accepted: true, outcome };
}

function isCreatorAction(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const action = value as Record<string, unknown>;
  return (
    ASSISTANT_CREATOR_DOMAINS.some((domain) => domain === action.domain) &&
    typeof action.brief === "string" &&
    Boolean(action.brief.trim()) &&
    action.brief.length <= 8000 &&
    Object.keys(action).every((key) => key === "domain" || key === "brief")
  );
}

export function isAssistantOutcome(value: unknown): value is AssistantOutcome {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const outcome = value as Record<string, unknown>;
  return (
    (outcome.kind === ASSISTANT_OUTCOME_KINDS.ANSWER ||
      outcome.kind === ASSISTANT_OUTCOME_KINDS.CONVERSATION) &&
    (outcome.creatorAction === undefined || isCreatorAction(outcome.creatorAction)) &&
    typeof outcome.text === "string" &&
    typeof outcome.requiresReadableContent === "boolean"
  );
}

export function isAcceptedAssistantOutcome(
  value: unknown,
): value is Extract<AssistantOutcomeValidation, { accepted: true }> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const result = value as Record<string, unknown>;
  return result.accepted === true && isAssistantOutcome(result.outcome);
}
