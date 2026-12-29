import { GripVertical, Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";
import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";
import {
  createBlankAnswerMarker,
  getBlankAnswerIds,
  normalizeBlankAnswerLineBreaks,
  splitByBlankAnswerMarkers,
} from "~/utils/blankAnswerMarkers";

import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";
import { makeAnswer } from "../quizAuthoring";

import type { QuestionEditor } from "../QuizEditMode";
import type { DragEvent } from "react";
import type { QuestionOption } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";

export const EDITABLE_FILL_IN_THE_BLANKS_TEST_ID = "quiz-editable-fill-in-the-blanks";

// A word in the sentence: a chip the caret skips, so it moves and deletes as one piece.
const WORD_CHIP_CLASS_NAME =
  "mx-0.5 inline-flex items-center rounded-mds-field-sm bg-primary-100 px-mds-8 text-mds-body-sm font-semibold leading-6 text-primary-700";

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const FORMATTING_TAGS = ["b", "strong", "i", "em", "u", "s", "code", "sub", "sup"];
const FORMATTING_TAG_REGEX = new RegExp(`^<(/?)(${FORMATTING_TAGS.join("|")})(?:\\s[^>]*)?>$`, "i");

const decodeText = (html: string) => {
  const decoder = document.createElement("textarea");
  decoder.innerHTML = html;
  return decoder.value;
};

// Works on tags one by one, since formatting may open before a blank and close after it.
const sentenceHtml = (html: string) =>
  html
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (/^<br\s*\/?>$/i.test(part)) return "<br>";
      const formatting = FORMATTING_TAG_REGEX.exec(part);
      if (formatting) return `<${formatting[1]}${formatting[2].toLowerCase()}>`;
      if (/^<[^>]*>$/.test(part)) return "";
      return escapeHtml(decodeText(part)).replaceAll("\n", "<br>");
    })
    .join("");

const REMOVE_WORD_CLASS_NAME =
  "ml-mds-4 grid size-4 place-items-center rounded-full text-[0.75rem] leading-none text-primary-700/70 hover:bg-primary-200 hover:text-primary-700";

// Lucide's grip-vertical, inline: the chip is plain HTML, not React.
const GRIP_ICON_SVG =
  '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/></svg>';

type ChipLabels = { drag: string; remove: string };

// Plain HTML: it lives in the browser-edited sentence and travels in drag data. The grip drags the
// chip to another place in the sentence, the word itself can be typed over, and × takes it out.
const wordChipHtml = (word: string, id: string, labels: ChipLabels) =>
  `<span contenteditable="false" data-blank-word="${id}" class="${WORD_CHIP_CLASS_NAME}">` +
  `<span draggable="true" data-drag-word title="${escapeHtml(labels.drag)}" class="-ml-mds-4 mr-mds-4 cursor-grab text-primary-700/60 active:cursor-grabbing">${GRIP_ICON_SVG}</span>` +
  `<span contenteditable="plaintext-only" data-word-text class="min-w-[1ch] cursor-text outline-none">${escapeHtml(word)}</span>` +
  `<button type="button" data-remove-word aria-label="${escapeHtml(labels.remove)}" class="${REMOVE_WORD_CLASS_NAME}">×</button></span>`;

// Only text, plain formatting tags and generated marker ids are stored. No editor markup, icons or
// HTML from a drag payload should reach a learner's prompt.
export function readBlankSentence(element: HTMLElement) {
  const options: QuestionOption[] = [];
  const readNode = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent ?? "");
    if (!(node instanceof HTMLElement)) return "";
    const id = node.dataset.blankWord;
    if (id) {
      const optionText = node.querySelector("[data-word-text]")?.textContent?.trim() ?? "";
      options.push({
        id,
        sortableId: id,
        optionText,
        displayOrder: options.length + 1,
        isCorrect: true,
      });
      return createBlankAnswerMarker(id);
    }
    if (node.tagName === "BR") return "<br>";
    const breakBefore = node.previousSibling && (node.tagName === "DIV" || node.tagName === "P");
    const content = Array.from(node.childNodes, readNode).join("");
    const tag = node.tagName.toLowerCase();
    if (FORMATTING_TAGS.includes(tag)) return content && `<${tag}>${content}</${tag}>`;
    return (breakBefore ? "<br>" : "") + content;
  };
  return { description: Array.from(element.childNodes, readNode).join(""), options };
}

export function EditableFillInTheBlanks({ editing }: { editing: QuestionEditor }) {
  const { t } = useTranslation();
  const { question, update, locked } = editing;
  const sentence = useRef<HTMLDivElement>(null);
  const words = question.options ?? [];
  const dragged = useRef<QuestionOption | null>(null);
  const isDragAndDrop = question.type === QuestionType.FILL_IN_THE_BLANKS_DND;
  const [newWord, setNewWord] = useState("");
  const newWordInput = useRef<HTMLInputElement>(null);
  const chipLabels: ChipLabels = {
    drag: t("studentLessonView.editMode.answerEditor.drag"),
    remove: t("studentLessonView.editMode.fillInBlanks.removeWord"),
  };
  const lastDescription = useRef<string | null>(null);
  useLayoutEffect(() => {
    const element = sentence.current;
    const description = question.description ?? "";
    if (!element) return;
    // A remote save can change the answer without changing its marker.
    // Patch just the text in that case, preserving the caret in the sentence.
    if (lastDescription.current === description) {
      const byId = new Map(words.map((word) => [word.sortableId, word.optionText]));
      for (const chip of element.querySelectorAll<HTMLElement>("[data-blank-word]")) {
        const word = byId.get(chip.dataset.blankWord ?? "");
        const text = chip.querySelector<HTMLElement>("[data-word-text]");
        if (text && word !== undefined && text.textContent?.trim() !== word)
          text.textContent = word;
      }
      return;
    }
    const parts = splitByBlankAnswerMarkers(normalizeBlankAnswerLineBreaks(description));
    element.innerHTML = parts
      .map(({ text, answerId }) => {
        const word = words.find(({ sortableId }) => sortableId === answerId);
        const chip = word ? wordChipHtml(word.optionText, word.sortableId, chipLabels) : "";
        return sentenceHtml(text) + chip;
      })
      .join("");
    lastDescription.current = description;
  });

  const sync = (remaining = words) => {
    const element = sentence.current;
    if (!element) return;
    const { description, options } = readBlankSentence(element);
    if (
      locked &&
      getBlankAnswerIds(description).join() !== getBlankAnswerIds(question.description).join()
    ) {
      // A translation cannot change the identity or ordering of blanks.
      lastDescription.current = null;
      update({ description: question.description });
      return;
    }
    lastDescription.current = description;
    const placed = new Set(options.map(({ sortableId }) => sortableId));
    const extras = (isDragAndDrop ? remaining : [])
      .filter((option) => !placed.has(option.sortableId))
      .map((option) => ({ ...option, isCorrect: false }));
    update({ description, options: [...options, ...extras] });
  };

  const placeWord = (word: QuestionOption, range?: Range) => {
    const element = sentence.current;
    if (!element || locked) return;
    const current = Array.from(element.querySelectorAll<HTMLElement>("[data-blank-word]")).find(
      (chip) => chip.dataset.blankWord === word.sortableId,
    );
    if (range && current?.contains(range.startContainer)) return;
    // Dropped onto another word: place it after that word, never inside it.
    const { startContainer } = range ?? {};
    const target =
      startContainer instanceof Element ? startContainer : startContainer?.parentElement;
    const occupied = target?.closest("[data-blank-word]");
    if (occupied) range?.setStartAfter(occupied);
    const template = document.createElement("template");
    template.innerHTML = wordChipHtml(word.optionText, word.sortableId, chipLabels);
    const chip = template.content.firstChild;
    if (!chip) return;
    current?.remove();
    if (range && element.contains(range.startContainer)) {
      range.collapse(true);
      range.insertNode(chip);
    } else element.append(chip);
    sync();
  };

  const addWord = () => {
    const text = newWord.trim();
    if (text && !locked) {
      const word = makeAnswer(words.length + 1, text);
      if (isDragAndDrop) update({ options: [...words, word] });
      else placeWord(word);
      setNewWord("");
    }
    newWordInput.current?.focus();
  };

  const startDrag = (event: DragEvent<HTMLElement>, word: QuestionOption) => {
    if (locked) return;
    dragged.current = word;
    event.dataTransfer.setData("text/plain", word.optionText);
    event.dataTransfer.effectAllowed = "copyMove";
  };

  const remove = (id: string) => {
    if (locked) return;
    sentence.current?.querySelectorAll<HTMLElement>("[data-blank-word]").forEach((chip) => {
      if (chip.dataset.blankWord === id) chip.remove();
    });
    sync(words.filter((word) => word.sortableId !== id));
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
          ref={sentence}
          data-testid={LEARNING_HANDLES.QUIZ_BLANK_SENTENCE}
          tabIndex={0}
          aria-multiline="true"
          aria-label={t("adminCourseView.curriculum.lesson.field.sentence")}
          contentEditable
          suppressContentEditableWarning
          data-placeholder={t("studentLessonView.editMode.fillInBlanks.sentencePlaceholder")}
          className="mt-mds-4 min-h-24 cursor-text rounded-mds-field-sm border border-dashed border-primary-300 px-mds-12 py-mds-8 text-mds-body leading-9 text-mds-text outline-none transition-colors focus:border-primary-500 empty:before:pointer-events-none empty:before:text-neutral-400 empty:before:content-[attr(data-placeholder)]"
          onInput={() => sync()}
          onPaste={(event) => {
            event.preventDefault();
            const selection = window.getSelection();
            if (!selection?.rangeCount) return;
            const range = selection.getRangeAt(0);
            range.deleteContents();
            const text = document.createTextNode(event.clipboardData.getData("text/plain"));
            range.insertNode(text);
            selection.collapse(text, text.length);
            sync();
          }}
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
            const id = removeButton.closest<HTMLElement>("[data-blank-word]")?.dataset.blankWord;
            if (id) remove(id);
          }}
          onDragStart={(event) => {
            const target = event.target as HTMLElement;
            const id = target.closest<HTMLElement>("[data-blank-word]")?.dataset.blankWord;
            const word = words.find((option) => option.sortableId === id);
            if (!word || !target.closest("[data-drag-word]")) {
              event.preventDefault();
              return;
            }
            startDrag(event, word);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            if (!dragged.current || locked) return;
            const point = (
              document as Document & {
                caretPositionFromPoint?: (
                  x: number,
                  y: number,
                ) => { offsetNode: Node; offset: number } | null;
              }
            ).caretPositionFromPoint?.(event.clientX, event.clientY);
            const range = point
              ? document.createRange()
              : document.caretRangeFromPoint?.(event.clientX, event.clientY);
            if (point) range?.setStart(point.offsetNode, point.offset);
            placeWord(dragged.current, range ?? undefined);
            dragged.current = null;
          }}
          onDragEnd={() => {
            dragged.current = null;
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
              key={word.sortableId}
              draggable={!locked}
              onDragStart={(event) => startDrag(event, word)}
              onDragEnd={() => {
                dragged.current = null;
              }}
              className={cn(
                WORD_CHIP_CLASS_NAME,
                "mx-0 cursor-grab gap-mds-4 active:cursor-grabbing",
              )}
            >
              <GripVertical aria-hidden="true" className="size-3.5 opacity-60" />
              <button type="button" disabled={locked} onClick={() => placeWord(word)}>
                {word.optionText}
              </button>
              <button
                type="button"
                aria-label={chipLabels.remove}
                disabled={locked}
                onClick={() => remove(word.sortableId)}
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
              disabled={locked}
              data-testid={LEARNING_HANDLES.QUIZ_BLANK_WORD}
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
              disabled={locked}
              data-testid={LEARNING_HANDLES.QUIZ_BLANK_ADD}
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
