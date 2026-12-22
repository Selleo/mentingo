import { GripVertical, Plus } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";
import {
  normalizeBlankAnswerLineBreaks,
  splitByBlankAnswerMarkers,
} from "~/utils/blankAnswerMarkers";

import type { QuizQuestion } from "./types";
import type { DragEvent } from "react";

export const EDITABLE_FILL_IN_THE_BLANKS_TEST_ID = "quiz-editable-fill-in-the-blanks";

// A word in the sentence: a chip the caret skips, so it moves and deletes as one piece.
const WORD_CHIP_CLASS_NAME =
  "mx-0.5 inline-flex items-center rounded-mds-field-sm bg-primary-100 px-mds-8 text-mds-body-sm font-semibold leading-6 text-primary-700";

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const stripTags = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

const REMOVE_WORD_CLASS_NAME =
  "ml-mds-4 grid size-4 place-items-center rounded-full text-[0.75rem] leading-none text-primary-700/70 hover:bg-primary-200 hover:text-primary-700";

// Lucide's grip-vertical, inline: the chip is plain HTML, not React.
const GRIP_ICON_SVG =
  '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/></svg>';

type ChipLabels = { drag: string; remove: string };

// Plain HTML: it lives in the browser-edited sentence and travels in drag data. The grip drags the
// chip to another place in the sentence, the word itself can be typed over, and × takes it out.
const wordChipHtml = (word: string, labels: ChipLabels) =>
  `<span contenteditable="false" data-blank-word class="${WORD_CHIP_CLASS_NAME}">` +
  `<span draggable="true" data-drag-word title="${escapeHtml(labels.drag)}" class="-ml-mds-4 mr-mds-4 cursor-grab text-primary-700/60 active:cursor-grabbing">${GRIP_ICON_SVG}</span>` +
  `<span contenteditable="true" data-word-text class="min-w-[1ch] cursor-text outline-none">${escapeHtml(word)}</span>` +
  `<button type="button" data-remove-word aria-label="${escapeHtml(labels.remove)}" class="${REMOVE_WORD_CLASS_NAME}">×</button></span>`;

type Word = { id: string; text: string };

// Quiz edit mode mock of a fill-in-the-blanks question, built as in the course editor: write the
// sentence, then drag words from the list into it; each word becomes a blank for learners. Nothing
// is saved.
export function EditableFillInTheBlanks({ question }: { question: QuizQuestion }) {
  const { t } = useTranslation();
  const [words, setWords] = useState<Word[]>(() =>
    (question.options ?? [])
      .filter(({ optionText }) => Boolean(optionText))
      .map(({ id, optionText }) => ({ id, text: optionText ?? "" })),
  );
  const [newWord, setNewWord] = useState("");
  const newWordInput = useRef<HTMLInputElement>(null);
  const chipLabels: ChipLabels = {
    drag: t("studentLessonView.editMode.answerEditor.drag"),
    remove: t("studentLessonView.editMode.fillInBlanks.removeWord"),
  };
  // A chip being moved within the sentence: taken out of its old place once dropped in the new one.
  const movingChip = useRef<HTMLElement | null>(null);
  const isDroppedInSentence = useRef(false);

  // The saved sentence, with its blanks shown as the words that fill them. Set once: from then on
  // the browser owns the text being edited.
  const initialSentenceHtml = useMemo(() => {
    const parts = splitByBlankAnswerMarkers(
      normalizeBlankAnswerLineBreaks(question.description ?? ""),
    );
    return parts
      .map((part) => {
        const text = escapeHtml(stripTags(part.text ?? ""));
        const word = question.options?.find(({ id }) => id === part.answerId)?.optionText;
        return part.answerId && word ? `${text}${wordChipHtml(word, chipLabels)}` : text;
      })
      .join("")
      .trim();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addWord = () => {
    const text = newWord.trim();
    // Nothing typed yet: take the user to the field instead of doing nothing.
    if (!text) {
      newWordInput.current?.focus();
      return;
    }
    setWords((current) => [...current, { id: crypto.randomUUID(), text }]);
    setNewWord("");
    newWordInput.current?.focus();
  };

  const startDrag = (event: DragEvent<HTMLSpanElement>, word: string) => {
    event.dataTransfer.setData("text/html", wordChipHtml(word, chipLabels));
    event.dataTransfer.setData("text/plain", word);
    event.dataTransfer.effectAllowed = "copy";
  };

  return (
    <div data-testid={EDITABLE_FILL_IN_THE_BLANKS_TEST_ID} className="flex flex-col gap-mds-16">
      <p className="text-mds-body-sm text-mds-text-secondary">
        {t("adminCourseView.curriculum.lesson.other.fillInTheBlanksDescription")}
      </p>

      <div className="flex flex-col gap-mds-4">
        <span className="text-mds-body-sm font-semibold text-mds-text">
          {t("adminCourseView.curriculum.lesson.field.sentence")}
        </span>
        <span className="text-mds-body-sm text-mds-text-muted">
          {t("adminCourseView.curriculum.lesson.other.fillInTheBlanksSentenceTip")}
        </span>
        <div
          role="textbox"
          tabIndex={0}
          aria-multiline="true"
          aria-label={t("adminCourseView.curriculum.lesson.field.sentence")}
          contentEditable
          suppressContentEditableWarning
          data-placeholder={t("studentLessonView.editMode.fillInBlanks.sentencePlaceholder")}
          className="mt-mds-4 min-h-24 cursor-text rounded-mds-field-sm border border-dashed border-primary-300 px-mds-12 py-mds-8 text-mds-body leading-9 text-mds-text outline-none transition-colors focus:border-primary-500 empty:before:pointer-events-none empty:before:text-neutral-400 empty:before:content-[attr(data-placeholder)]"
          dangerouslySetInnerHTML={{ __html: initialSentenceHtml }}
          onKeyDown={(event) => {
            // Enter in a chip's word ends editing it rather than breaking the line.
            const wordText = (event.target as HTMLElement).closest<HTMLElement>("[data-word-text]");
            if (!wordText || event.key !== "Enter") return;
            event.preventDefault();
            wordText.blur();
          }}
          onClick={(event) => {
            const removeButton = (event.target as HTMLElement).closest("[data-remove-word]");
            if (!removeButton) return;
            event.preventDefault();
            removeButton.closest("[data-blank-word]")?.remove();
          }}
          onDragStart={(event) => {
            const chip = (event.target as HTMLElement).closest<HTMLElement>("[data-blank-word]");
            if (!chip) return;
            // Only the grip moves a chip: a drag from the word itself selects its text.
            if (!(event.target as HTMLElement).closest("[data-drag-word]")) {
              event.preventDefault();
              return;
            }
            movingChip.current = chip;
            isDroppedInSentence.current = false;
            const word = chip.querySelector("[data-word-text]")?.textContent ?? "";
            event.dataTransfer.setData("text/html", wordChipHtml(word, chipLabels));
            event.dataTransfer.setDragImage(chip, 0, 0);
            event.dataTransfer.setData("text/plain", word);
            event.dataTransfer.effectAllowed = "copyMove";
          }}
          onDrop={() => {
            isDroppedInSentence.current = true;
          }}
          onDragEnd={() => {
            // The browser has put a copy where it was dropped: drop the original.
            if (isDroppedInSentence.current) movingChip.current?.remove();
            movingChip.current = null;
          }}
        />
      </div>

      <div className="flex flex-col gap-mds-4">
        <span className="text-mds-body-sm font-semibold text-mds-text">
          {t("adminCourseView.curriculum.lesson.field.words")}
        </span>
        <span className="text-mds-body-sm text-mds-text-muted">
          {t("adminCourseView.curriculum.lesson.other.fillInTheBlanksWordTip")}
        </span>
        <div className="mt-mds-4 flex flex-wrap items-center gap-mds-8">
          {words.map((word) => (
            // The chip drags into the sentence; its × takes the word off the list.
            <span
              key={word.id}
              draggable
              onDragStart={(event) => startDrag(event, word.text)}
              className={cn(
                WORD_CHIP_CLASS_NAME,
                "mx-0 cursor-grab gap-mds-4 active:cursor-grabbing",
              )}
            >
              <GripVertical aria-hidden="true" className="size-3.5 opacity-60" />
              {word.text}
              <button
                type="button"
                aria-label={chipLabels.remove}
                onClick={() => setWords((current) => current.filter(({ id }) => id !== word.id))}
                className={REMOVE_WORD_CLASS_NAME}
              >
                ×
              </button>
            </span>
          ))}
          {/* Not a form: the card sits inside the quiz's form, so Enter is handled here. */}
          <div className="flex items-center gap-mds-4">
            <input
              ref={newWordInput}
              value={newWord}
              onChange={(event) => setNewWord(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                addWord();
              }}
              placeholder={t("studentLessonView.editMode.fillInBlanks.newWordPlaceholder")}
              aria-label={t("studentLessonView.editMode.fillInBlanks.newWordPlaceholder")}
              className="h-8 w-36 rounded-mds-field-sm border border-dashed border-primary-300 bg-transparent px-mds-8 text-mds-body-sm outline-none focus:border-primary-500"
            />
            <button
              type="button"
              onClick={addWord}
              className="flex items-center gap-mds-4 rounded-mds-field-sm px-mds-8 py-mds-4 text-mds-body-sm font-semibold text-primary-700 transition-colors hover:bg-primary-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
            >
              <Plus aria-hidden="true" className="size-4" />
              {t("adminCourseView.curriculum.lesson.button.addWords")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
