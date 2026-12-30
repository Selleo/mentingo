import { MESSAGE_ROLE } from "src/ai/utils/ai.type";

import type { MessageRole } from "src/ai/utils/ai.type";

type JudgeConversationMessage = { role: MessageRole; content: string };

export const buildJudgeConversation = (history: JudgeConversationMessage[]) => {
  const turns = history
    .filter(({ role }) => role === MESSAGE_ROLE.USER || role === MESSAGE_ROLE.MENTOR)
    .map(({ role, content }) => ({
      speaker: role === MESSAGE_ROLE.USER ? "learner" : "mentor",
      text: content,
    }));

  // Escaping "<" keeps message text from closing the conversation tag.
  return [
    "<conversation>",
    JSON.stringify(turns, null, 1).replace(/</g, "\\u003c"),
    "</conversation>",
  ].join("\n");
};
