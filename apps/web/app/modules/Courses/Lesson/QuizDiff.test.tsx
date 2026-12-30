import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { quizDocument } from "~/api/mutations/useSaveInlineQuiz";
import i18next from "~/utils/mocks/i18next.mock";
import { renderWith } from "~/utils/testUtils";

import { diffQuizQuestions, QuizQuestionDiff, QuizSettingsDiff } from "./QuizDiff";

import type { LessonAuthoringTarget } from "~/api/queries/useLessonAuthoring";

const target = {
  lesson: {
    title: "Quiz",
    questions: [
      {
        id: "question",
        type: "single_choice",
        title: "What comes first?",
        options: [
          { id: "one", optionText: "A greeting", isCorrect: true, displayOrder: 1 },
          { id: "two", optionText: "The invoice", isCorrect: false, displayOrder: 2 },
        ],
      },
    ],
  },
} as unknown as LessonAuthoringTarget;

const arrangeBodies = () => {
  const { body: saved } = quizDocument(target);
  return { saved, mine: structuredClone(saved) };
};
const render = (view: JSX.Element) => renderWith({ withQuery: true }).render(view);

describe("quiz differences", () => {
  it("marks changed words and answers inside the question", () => {
    const { saved, mine } = arrangeBodies();
    const [question] = mine.questions;
    question.title = "What comes last?";
    question.options?.forEach((option) => {
      option.isCorrect = !option.isCorrect;
    });
    const [entry] = diffQuizQuestions(saved, mine);
    render(<QuizQuestionDiff entry={entry} number={1} />);

    expect(screen.getByText("first?")).toHaveClass("line-through");
    expect(screen.getByText("last?")).toHaveClass("bg-success-100");
    const correct = i18next.t("studentLessonView.editMode.answerEditor.correct");
    const [noLonger, now] = screen.getAllByText(correct);
    expect(noLonger).toHaveClass("line-through");
    expect(now).toHaveClass("bg-success-100");
  });

  it("shows changed settings and mentions changes it cannot mark", () => {
    const { saved, mine } = arrangeBodies();
    mine.thresholdScore = 80;
    const other = i18next.t("studentLessonView.inline.otherDifferences");
    const { unmount } = render(<QuizSettingsDiff saved={saved} mine={mine} />);
    expect(screen.getByText("80%")).toBeInTheDocument();
    expect(screen.queryByText(other)).toBeNull();
    unmount();

    const [option] = mine.questions[0].options ?? [];
    option.feedback = "Well done";
    render(<QuizSettingsDiff saved={saved} mine={mine} />);
    expect(screen.getByText(other)).toBeInTheDocument();
  });
});
