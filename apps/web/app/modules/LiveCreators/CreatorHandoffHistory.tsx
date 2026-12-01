import { useTranslation } from "react-i18next";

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
      <h3 className="text-sm font-medium text-neutral-600">{t("liveCreator.handoffHistory")}</h3>
      {history.map((turn, index) => (
        <ChatMessage
          key={index}
          id={`handoff-${index}`}
          role={turn.role}
          content={turn.text}
          aiName={t("navigationSideBar.aiAssistant")}
          userName={t("liveCreator.you")}
        />
      ))}
    </section>
  );
}
