import { useTranslation } from "react-i18next";

import { PersonMessageText } from "~/modules/AiPeople/PersonMessageText";
import ChatMessage from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatMessage";

import type { HandoffTurn } from "./liveCreator.types";

export function CreatorHandoffHistory({ history }: { history?: HandoffTurn[] }) {
  const { t } = useTranslation();
  if (!history?.length) return null;
  return (
    <section
      aria-label={t("liveCreator.handoffHistory")}
      data-testid="creator-handoff-history"
      className="space-y-4"
    >
      {history.map((turn, index) => (
        <ChatMessage
          key={index}
          id={`handoff-${index}`}
          role={turn.role}
          contentNode={turn.role === "user" ? <PersonMessageText text={turn.text} /> : undefined}
          content={turn.text}
          aiName={t("navigationSideBar.aiAssistant")}
          userName={t("liveCreator.you")}
        />
      ))}
    </section>
  );
}
