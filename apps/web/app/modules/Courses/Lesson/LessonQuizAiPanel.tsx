import { MessageSquareText, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";
import { AssistantComposer } from "~/modules/Assistant/components/AssistantComposer";
import ChatLoader from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatLoader";

import { LESSON_PROTOTYPE_HANDLES } from "../../../../e2e/data/learning/handles";

import { MOCK_WRITING_TIME } from "./lessonAiMock";
import { LESSON_PANEL_HEADING_CLASS_NAME, LessonAiNoteCard } from "./LessonAiPanel";

type QuizRequest = { id: string; text: string; version: number; quote?: string };

/** A comment for AI on one question, from the AI button in the question's toolbar. */
export const QUIZ_AI_COMMENT_EVENT = "lesson-quiz-ai-comment";
export type QuizAiCommentDetail = { quote: string; comment: string };

// The AI panel beside a quiz in edit mode: the same look and flow as beside a lesson's text, but a
// mock only. A request shows as a card, AI "writes" for a moment and reports a proposal; the quiz's
// questions do not change yet.
export function LessonQuizAiPanel({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [instruction, setInstruction] = useState("");
  const [request, setRequest] = useState<QuizRequest | null>(null);
  const [isWriting, setIsWriting] = useState(false);
  const writingTimer = useRef<number>();

  useEffect(() => () => window.clearTimeout(writingTimer.current), []);

  const startRequest = (text: string, quote?: string) => {
    window.clearTimeout(writingTimer.current);
    setRequest((current) => ({
      id: current?.id ?? crypto.randomUUID(),
      text,
      // A comment on a question replaces what the card is about; a follow-up keeps it.
      quote: quote ?? current?.quote,
      version: (current?.version ?? 0) + 1,
    }));
    setIsWriting(true);
    writingTimer.current = window.setTimeout(() => setIsWriting(false), MOCK_WRITING_TIME);
  };

  const send = () => {
    const text = instruction.trim();
    if (!text) return;
    setInstruction("");
    startRequest(text);
  };

  // AI starts on a question's comment at once, as on a comment in a lesson's text.
  useEffect(() => {
    const handleComment = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const { quote, comment } = event.detail as QuizAiCommentDetail;
      startRequest(comment, quote);
    };
    window.addEventListener(QUIZ_AI_COMMENT_EVENT, handleComment);
    return () => window.removeEventListener(QUIZ_AI_COMMENT_EVENT, handleComment);
  });

  const cancelWriting = () => {
    window.clearTimeout(writingTimer.current);
    setIsWriting(false);
  };

  return (
    <section
      data-testid={LESSON_PROTOTYPE_HANDLES.QUIZ_AI_PANEL}
      aria-labelledby="lesson-quiz-ai-panel-title"
      className={cn(
        "flex min-h-0 flex-col rounded-mds-card border border-mds-border bg-mds-bg-surface",
        className,
      )}
    >
      <h2
        id="lesson-quiz-ai-panel-title"
        className={cn(LESSON_PANEL_HEADING_CLASS_NAME, "p-mds-16 pb-mds-12")}
      >
        <Sparkles aria-hidden="true" className="size-4 text-primary-700" />
        {t("studentLessonView.editMode.aiNotes.panelTitle")}
      </h2>

      <div className="min-h-0 flex-1 overflow-y-auto px-mds-16">
        {request ? (
          <ul className="flex flex-col gap-mds-8 pb-mds-8">
            <LessonAiNoteCard
              quote={request.quote ?? t("studentLessonView.editMode.aiNotes.quizScope")}
              comment={request.text}
              proposalVersion={isWriting ? null : request.version}
              isWriting={isWriting}
              onShow={() => undefined}
              onRemove={() => {
                cancelWriting();
                setRequest(null);
              }}
            />
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-mds-8 rounded-mds-field border border-dashed border-mds-border px-mds-16 py-mds-24 text-center">
            <MessageSquareText aria-hidden="true" className="size-5 text-mds-text-muted" />
            <p className="text-mds-button-sm text-mds-text-muted">
              {t("studentLessonView.editMode.aiNotes.quizEmpty")}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-mds-8 p-mds-12">
        {isWriting && (
          <div className="px-mds-4 py-mds-4">
            <ChatLoader
              aiName={t("navigationSideBar.aiAssistant")}
              status={t("studentLessonView.editMode.aiNotes.thinking", { count: 1 })}
            />
          </div>
        )}
        <AssistantComposer
          embedded
          canSendEmpty={false}
          value={instruction}
          onChange={setInstruction}
          onSend={send}
          onCancel={cancelWriting}
          running={isWriting}
          submitting={false}
          cancelling={false}
          placeholder={t(
            request
              ? "studentLessonView.editMode.aiNotes.refinePlaceholder"
              : "studentLessonView.editMode.aiNotes.quizPlaceholder",
          )}
        />
      </div>
    </section>
  );
}
