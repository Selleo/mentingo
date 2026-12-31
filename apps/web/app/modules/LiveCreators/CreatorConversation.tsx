import { useTranslation } from "react-i18next";

import { useCreatorTurnChanges } from "~/api/queries/liveCreators/useCreatorTurnChanges";
import { PersonMessageText } from "~/modules/AiPeople/PersonMessageText";
import { AuthoringPendingIndicator } from "~/modules/CourseAuthoring/components/AuthoringPendingIndicator";
import ChatMessage from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatMessage";

import { CreatorChangeList } from "./CreatorChangeList";
import { CreatorHandoffHistory } from "./CreatorHandoffHistory";
import { CreatorReply } from "./CreatorReply";
import { useCreatorView } from "./creatorViewContext";

import type { LiveCreatorSnapshot } from "./liveCreator.types";
import type { ReactNode } from "react";

type Turn = LiveCreatorSnapshot["turns"][number];
type Exchange = { request?: Turn; replies: Turn[] };

const GENERATION_ERRORS = ["creator_generation_failed", "creator_worker_interrupted"];
const isGenerationError = (turn: Turn) =>
  turn.role === "assistant" && GENERATION_ERRORS.includes(turn.text);

function groupByRequest(turns: Turn[]) {
  const exchanges: Exchange[] = [];
  for (const turn of turns) {
    const current = exchanges.at(-1);
    if (turn.role === "user") exchanges.push({ request: turn, replies: [] });
    else if (current) current.replies.push(turn);
    else exchanges.push({ replies: [turn] });
  }
  return exchanges;
}

/** The conversation, where every reply keeps the changes it made. */
export function CreatorConversation({
  snapshot,
  title,
  notice,
}: {
  snapshot: LiveCreatorSnapshot;
  title: string;
  notice: ReactNode;
}) {
  const { t } = useTranslation();
  const { changes } = useCreatorView();
  const { data: log, isError } = useCreatorTurnChanges(snapshot);
  const { turns, status, handoffHistory } = snapshot;
  const working = status === "generating";
  const lastTurn = turns.at(-1);
  // The notice below the conversation already explains the latest failure.
  const isExplained = (turn: Turn) =>
    status === "failed" && turn === lastTurn && isGenerationError(turn);
  const exchanges = groupByRequest(turns);
  const changedIds = new Set(changes.map(({ id }) => id));
  const seenIds = new Set<string>();
  let requestIndex = -1;

  return (
    <div className="space-y-mds-16 pt-3">
      <CreatorHandoffHistory history={handoffHistory} />
      {exchanges.map(({ request, replies }, index) => {
        if (request) requestIndex += 1;
        const isLast = index === exchanges.length - 1;
        const isLive = working && isLast;
        const ids = ((request && log?.turns[requestIndex]) ?? []).filter((id) =>
          changedIds.has(id),
        );
        const revisitedIds = new Set(ids.filter((id) => seenIds.has(id)));
        for (const id of ids) seenIds.add(id);
        const shownReplies = replies.filter((turn) => !isExplained(turn));
        // Without the events, the whole draft is still listed once.
        const showsWholeDraft = isError && !log && isLast && changes.length > 0;
        const hasList = ids.length > 0 || showsWholeDraft;
        return (
          <div key={request?.id ?? replies[0]?.id} className="space-y-mds-16">
            {request && (
              <ChatMessage
                id={request.id}
                role={request.role}
                contentNode={<PersonMessageText text={request.text} mentions={request.mentions} />}
                userName={t("liveCreator.you")}
                isCompact
              />
            )}
            {(shownReplies.length > 0 || hasList || isLive) && (
              <CreatorReply>
                {shownReplies.map((turn) => (
                  <ChatMessage
                    key={turn.id}
                    id={turn.id}
                    role={turn.role}
                    mentions={turn.mentions}
                    content={
                      isGenerationError(turn) ? t("liveCreator.workspace.turnFailed") : turn.text
                    }
                    aiName={title}
                    messageMaxWidthClass="max-w-full"
                    isCompact
                  />
                ))}
                {hasList && (
                  <CreatorChangeList
                    ids={showsWholeDraft ? undefined : ids}
                    revisitedIds={revisitedIds}
                    isLive={isLive}
                  />
                )}
                {isLive && (
                  <AuthoringPendingIndicator label={t("courseAuthoring.conversation.working")} />
                )}
              </CreatorReply>
            )}
          </div>
        );
      })}
      {notice}
    </div>
  );
}
