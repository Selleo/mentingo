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
});
