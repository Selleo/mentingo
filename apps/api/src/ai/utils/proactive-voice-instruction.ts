import type { AiVoiceProactiveCut } from "src/ai/ai-chat.types";

/** Never interpolate a provider string, learner fragment or role text as a system instruction. */
export function proactiveVoiceInstruction(cut: AiVoiceProactiveCut) {
  const subject =
    cut.scope === "seats" ? "the number of people covered" : "the recurring monthly price";
  if (cut.action === "redirect") {
    return `Your question about ${subject} is still open. Ask for that detail directly, unless it has already been answered. In that case, act on the answer instead of asking again.`;
  }
  return `You have heard enough to respond about ${subject}. React to the specific answer and take the next step permitted by your character. If the answer is unclear, ask one brief clarification. Never invent a number or a commitment.`;
}
