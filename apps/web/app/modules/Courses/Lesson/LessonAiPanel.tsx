import { Check, LoaderCircle, MessageSquareText, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { cn } from "~/lib/utils";
import { AssistantComposer } from "~/modules/Assistant/components/AssistantComposer";
import ChatLoader from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatLoader";

import { LESSON_PROTOTYPE_HANDLES } from "../../../../e2e/data/learning/handles";

import { MOCK_WRITING_TIME, mockRewriteNotes } from "./lessonAiMock";
import {
  acceptAllLessonAiProposals,
  addLessonWideNotes,
  getLessonAiNotes,
  rejectAllLessonAiProposals,
  removeLessonAiNote,
  removeLessonWideNotes,
  setLessonAiWriting,
  scrollToLessonAiNote,
  setLessonAiProposals,
} from "./lessonAiNotes";

import type { LessonAiNoteCardProps } from "./LessonAiPanel.types";
import type { Editor } from "@tiptap/react";

// The AI panel of the lesson edit mode mock, below the table of contents. Comments on selected
// lesson text are listed here as notes; AI starts on each as soon as it is added, and its proposals
// show in the lesson text to accept, reject or refine. A message here is about the whole lesson, or
// refines every proposal at once. AI is mocked: `mockRewriteNotes` stands in for it.

export const LESSON_AI_PANEL_WRITING_TEST_ID = "lesson-ai-panel-writing";

const EMPTY_NOTES_STATE = { notes: [], proposals: [], isWriting: false, writingNoteIds: [] };

// Same look as the accept and reject buttons on each proposal's card in the lesson text.
const PROPOSAL_BUTTON_CLASS_NAME =
  "inline-flex h-7 items-center gap-mds-4 rounded-full px-mds-12 text-mds-button-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]";

export const LESSON_PANEL_HEADING_CLASS_NAME =
  "flex items-center gap-mds-8 font-mds-display text-mds-button-sm font-semibold uppercase tracking-[var(--mds-text-label-tracking)] text-mds-text-muted";

/** Notes and proposals of the editor, kept in step with every change to the lesson. */
const useLessonAiNotes = (editor: Editor) =>
  useSyncExternalStore(
    (onChange) => {
      editor.on("transaction", onChange);
      return () => {
        editor.off("transaction", onChange);
      };
    },
    () => (editor.isDestroyed ? EMPTY_NOTES_STATE : getLessonAiNotes(editor)),
    () => EMPTY_NOTES_STATE,
  );

export function LessonAiNoteCard({
  quote,
  comment,
  proposalVersion,
  isWriting,
  onShow,
  onRemove,
}: LessonAiNoteCardProps) {
  const { t } = useTranslation();

  return (
    <li className="group relative rounded-mds-field border border-mds-border bg-mds-bg-surface">
      <button
        type="button"
        onClick={onShow}
        className="flex w-full flex-col gap-mds-8 rounded-mds-field p-mds-12 pr-mds-32 text-start hover:bg-mds-bg-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
      >
        <span className="line-clamp-2 border-l-2 border-primary-400 pl-mds-8 text-mds-button-sm text-mds-text-muted">
          {quote}
        </span>
        {comment && <span className="text-mds-body-sm text-mds-text">{comment}</span>}
        {isWriting && (
          <span className="flex items-center gap-mds-4 text-mds-button-sm font-semibold text-primary-700">
            <LoaderCircle
              aria-hidden="true"
              className="size-3.5 animate-spin motion-reduce:animate-none"
            />
            {t("studentLessonView.editMode.aiNotes.writing")}
          </span>
        )}
        {proposalVersion !== null && !isWriting && (
          <span className="text-mds-button-sm font-semibold text-primary-700">
            {t("studentLessonView.editMode.aiNotes.proposalReady", { version: proposalVersion })}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t("studentLessonView.editMode.aiNotes.removeNote")}
        className="absolute right-mds-8 top-mds-8 grid size-6 place-items-center rounded-full text-mds-text-muted hover:bg-mds-bg-subtle hover:text-mds-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}

export function LessonAiPanel({ editor, className }: { editor: Editor; className?: string }) {
  const { t } = useTranslation();
  const { notes, proposals, isWriting, writingNoteIds } = useLessonAiNotes(editor);
  // AI working on anything: a panel request, or single notes (new comments, card requests).
  const isAnyWriting = isWriting || writingNoteIds.length > 0;
  const [instruction, setInstruction] = useState("");
  // Whole-lesson notes added for the request AI is answering, taken back if it is stopped.
  const addedLessonNoteIds = useRef<string[]>([]);
  // The latest request about the whole lesson, shown on its card.
  const [lessonRequest, setLessonRequest] = useState("");
  const writingTimer = useRef<number>();

  // Leaving mid-answer: stop the mock and drop the writing state from the lesson text.
  useEffect(
    () => () => {
      window.clearTimeout(writingTimer.current);
      if (!editor.isDestroyed && getLessonAiNotes(editor).isWriting) {
        setLessonAiWriting(editor, false);
      }
    },
    [editor],
  );

  const selectionNotes = notes.filter((note) => note.scope === "selection");
  const lessonNotes = notes.filter((note) => note.scope === "lesson");
  const lessonProposalVersion = Math.max(
    0,
    ...proposals
      .filter((proposal) => lessonNotes.some((note) => note.id === proposal.noteId))
      .map((proposal) => proposal.version),
  );

  const send = () => {
    // With no notes the request is about the whole lesson, so it needs words.
    if (!notes.length && !instruction.trim()) return;
    const request = instruction;
    // The whole-lesson card shows the latest request about it.
    const isAboutWholeLesson = !notes.length || lessonNotes.length > 0;
    if (isAboutWholeLesson && request.trim()) setLessonRequest(request.trim());
    setInstruction("");
    // A request about the whole lesson marks its paragraphs at once, so AI is seen working on them.
    addedLessonNoteIds.current = notes.length ? [] : addLessonWideNotes(editor).map(({ id }) => id);
    setLessonAiWriting(editor, true);
    writingTimer.current = window.setTimeout(() => {
      if (editor.isDestroyed) return;
      addedLessonNoteIds.current = [];
      // With proposals already in the lesson, the request refines them: one more version each.
      const { notes: currentNotes, proposals: currentProposals } = getLessonAiNotes(editor);
      setLessonAiProposals(editor, mockRewriteNotes(currentNotes, request, currentProposals));
    }, MOCK_WRITING_TIME);
  };

  const cancelWriting = () => {
    window.clearTimeout(writingTimer.current);
    addedLessonNoteIds.current.forEach((noteId) => removeLessonAiNote(editor, noteId));
    addedLessonNoteIds.current = [];
    setLessonAiWriting(editor, false);
  };

  return (
    <section
      data-testid={LESSON_PROTOTYPE_HANDLES.AI_PANEL}
      aria-labelledby="lesson-ai-panel-title"
      className={cn(
        "flex min-h-0 flex-col rounded-mds-card border border-mds-border bg-mds-bg-surface",
        className,
      )}
    >
      <h2
        id="lesson-ai-panel-title"
        className={cn(LESSON_PANEL_HEADING_CLASS_NAME, "p-mds-16 pb-mds-12")}
      >
        <Sparkles aria-hidden="true" className="size-4 text-primary-700" />
        {t("studentLessonView.editMode.aiNotes.panelTitle")}
      </h2>

      <div className="min-h-0 flex-1 overflow-y-auto px-mds-16">
        {notes.length === 0 && (
          <div className="flex flex-col items-center gap-mds-8 rounded-mds-field border border-dashed border-mds-border px-mds-16 py-mds-24 text-center">
            <MessageSquareText aria-hidden="true" className="size-5 text-mds-text-muted" />
            <p className="text-mds-button-sm text-mds-text-muted">
              {t("studentLessonView.editMode.aiNotes.emptyNotes")}
            </p>
          </div>
        )}
        {notes.length > 0 && (
          <ul className="flex flex-col gap-mds-8 pb-mds-8">
            {lessonNotes.length > 0 && (
              <LessonAiNoteCard
                quote={t("studentLessonView.editMode.aiNotes.wholeLesson", {
                  count: lessonNotes.length,
                })}
                comment={lessonRequest}
                proposalVersion={lessonProposalVersion || null}
                isWriting={isWriting}
                onShow={() => scrollToLessonAiNote(editor, lessonNotes[0].id)}
                onRemove={() => removeLessonWideNotes(editor)}
              />
            )}
            {selectionNotes.map((note) => (
              <LessonAiNoteCard
                key={note.id}
                quote={note.quote}
                comment={note.comment}
                isWriting={isWriting || writingNoteIds.includes(note.id)}
                proposalVersion={
                  proposals.find((proposal) => proposal.noteId === note.id)?.version ?? null
                }
                onShow={() => scrollToLessonAiNote(editor, note.id)}
                onRemove={() => removeLessonAiNote(editor, note.id)}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-mds-8 p-mds-12">
        {proposals.length > 0 && !isAnyWriting && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-mds-8 rounded-mds-field bg-primary-50 px-mds-12 py-mds-8"
          >
            <span className="text-mds-button-sm font-semibold text-primary-800">
              {t("studentLessonView.editMode.aiNotes.proposalsCount", { count: proposals.length })}
            </span>
            <span className="flex gap-mds-4">
              <button
                type="button"
                onClick={() => rejectAllLessonAiProposals(editor)}
                className={cn(
                  PROPOSAL_BUTTON_CLASS_NAME,
                  "border border-brand bg-mds-bg-surface text-brand hover:opacity-80",
                )}
              >
                <X aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
                {t("studentLessonView.editMode.aiNotes.rejectAll")}
              </button>
              <button
                type="button"
                onClick={() => acceptAllLessonAiProposals(editor)}
                className={cn(
                  PROPOSAL_BUTTON_CLASS_NAME,
                  "bg-brand text-contrast hover:opacity-90",
                )}
              >
                <Check aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
                {t("studentLessonView.editMode.aiNotes.acceptAll")}
              </button>
            </span>
          </div>
        )}
        {/* The AI assistant's own "working on it" message, with this request's progress. */}
        {isAnyWriting && (
          <div data-testid={LESSON_AI_PANEL_WRITING_TEST_ID} className="px-mds-4 py-mds-4">
            <ChatLoader
              aiName={t("navigationSideBar.aiAssistant")}
              status={t("studentLessonView.editMode.aiNotes.thinking", {
                count: isWriting ? notes.length : writingNoteIds.length,
              })}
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
            match({ hasProposals: proposals.length > 0 })
              .with(
                { hasProposals: true },
                () => "studentLessonView.editMode.aiNotes.refinePlaceholder",
              )
              .otherwise(() => "studentLessonView.editMode.aiNotes.lessonPlaceholder"),
          )}
        />
      </div>
    </section>
  );
}
