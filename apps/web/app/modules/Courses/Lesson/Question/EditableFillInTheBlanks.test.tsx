import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";
import { createBlankAnswerMarker } from "~/utils/blankAnswerMarkers";

import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";
import { makeAnswer } from "../quizAuthoring";

import { EditableFillInTheBlanks, readBlankSentence } from "./EditableFillInTheBlanks";

import type { QuestionEditor } from "../QuizEditMode";

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

function setup(type: QuestionType) {
  const answer = makeAnswer(1, "Paris", true);
  const description = "The capital is " + createBlankAnswerMarker(answer.sortableId);
  const editing: QuestionEditor = {
    question: {
      sortableId: crypto.randomUUID(),
      displayOrder: 1,
      type,
      title: "Complete the sentence",
      description,
      options: [answer],
    },
    locked: false,
    update: vi.fn(),
  };
  const { rerender } = render(<EditableFillInTheBlanks editing={editing} />);
  const sentence = screen.getByTestId(LEARNING_HANDLES.QUIZ_BLANK_SENTENCE);
  return { editing, sentence, answer, description, rerender };
}

describe("EditableFillInTheBlanks", () => {
  it("refreshes an answer with an unchanged marker when loading a saved revision", () => {
    const { editing, sentence, answer, description, rerender } = setup(
      QuestionType.FILL_IN_THE_BLANKS_TEXT,
    );
    const chip = sentence.querySelector("[data-blank-word]");
    const replacement = { ...answer, optionText: "<i>London</i> & Paris" };
    rerender(
      <EditableFillInTheBlanks
        editing={{ ...editing, question: { ...editing.question, options: [replacement] } }}
      />,
    );
    expect(sentence.querySelector("[data-blank-word]")).toBe(chip);
    expect(sentence.querySelector("i")).toBeNull();
    expect(sentence.textContent).toContain(replacement.optionText);
    expect(readBlankSentence(sentence)).toEqual({ description, options: [replacement] });
    expect(editing.update).not.toHaveBeenCalled();
  });

  it.each([QuestionType.FILL_IN_THE_BLANKS_TEXT, QuestionType.FILL_IN_THE_BLANKS_DND])(
    "after keyboard deletion, keeps unused words only for drag and drop (%s)",
    (type) => {
      const { editing, sentence, answer } = setup(type);
      sentence.querySelector("[data-blank-word]")?.remove();
      fireEvent.input(sentence);
      expect(editing.update).toHaveBeenCalledWith({
        description: "The capital is ",
        options:
          type === QuestionType.FILL_IN_THE_BLANKS_DND ? [{ ...answer, isCorrect: false }] : [],
      });
    },
  );

  it("keeps simple formatting, even around a blank, and drops everything else", () => {
    const { editing, sentence, answer, rerender } = setup(QuestionType.FILL_IN_THE_BLANKS_TEXT);
    const marker = createBlankAnswerMarker(answer.sortableId);
    const description = `Visit <strong class="old" onclick="alert(1)">the city ${marker} soon</strong> &amp; <em>rest</em><script>x</script>`;
    rerender(
      <EditableFillInTheBlanks
        editing={{ ...editing, question: { ...editing.question, description } }}
      />,
    );

    expect(sentence.querySelector("strong [data-blank-word]")).not.toBeNull();
    expect(sentence.querySelector("script")).toBeNull();
    expect(readBlankSentence(sentence).description).toBe(
      `Visit <strong>the city ${marker} soon</strong> &amp; <em>rest</em>x`,
    );
  });

  it("places a word dropped onto another word after it", () => {
    const first = makeAnswer(1, "Paris", true);
    const second = makeAnswer(2, "France", true);
    const update = vi.fn();
    render(
      <EditableFillInTheBlanks
        editing={{
          question: {
            sortableId: crypto.randomUUID(),
            displayOrder: 1,
            type: QuestionType.FILL_IN_THE_BLANKS_DND,
            title: "Order",
            description: `${createBlankAnswerMarker(first.sortableId)} is in ${createBlankAnswerMarker(second.sortableId)}`,
            options: [first, second],
          },
          locked: false,
          update,
        }}
      />,
    );
    const sentence = screen.getByTestId(LEARNING_HANDLES.QUIZ_BLANK_SENTENCE);
    const [firstChip, secondChip] = sentence.querySelectorAll("[data-blank-word]");
    const range = document.createRange();
    range.setStart(firstChip.querySelector("[data-word-text]")?.firstChild ?? firstChip, 1);
    Object.assign(document, { caretRangeFromPoint: () => range });
    const grip = secondChip.querySelector("[data-drag-word]") ?? secondChip;
    fireEvent.dragStart(grip, { dataTransfer: { setData: vi.fn() } });
    fireEvent.drop(sentence);
    Reflect.deleteProperty(document, "caretRangeFromPoint");

    expect(sentence.querySelector("[data-blank-word] [data-blank-word]")).toBeNull();
    expect(update).toHaveBeenLastCalledWith({
      description: `${createBlankAnswerMarker(first.sortableId)}${createBlankAnswerMarker(second.sortableId)} is in `,
      options: [
        expect.objectContaining({ optionText: "Paris" }),
        expect.objectContaining({ optionText: "France" }),
      ],
    });
  });
});
