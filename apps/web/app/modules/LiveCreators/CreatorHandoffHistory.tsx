import { useTranslation } from "react-i18next";

import { PersonMessageText } from "~/modules/AiPeople/PersonMessageText";
import ChatMessage from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatMessage";

import { CreatorReply } from "./CreatorReply";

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
      {history.map((turn, index) =>
        turn.role === "user" ? (
          <ChatMessage
            key={index}
            id={`handoff-${index}`}
            role={turn.role}
            contentNode={<PersonMessageText text={turn.text} />}
            userName={t("liveCreator.you")}
            isCompact
          />
        ) : (
          <CreatorReply key={index}>
            <ChatMessage
              id={`handoff-${index}`}
              role={turn.role}
              content={turn.text}
              aiName={t("navigationSideBar.aiAssistant")}
              messageMaxWidthClass="max-w-full"
              isCompact
            />
          </CreatorReply>
        ),
      )}
    </section>
  );
}
