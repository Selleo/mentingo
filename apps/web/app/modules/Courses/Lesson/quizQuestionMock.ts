import { match } from "ts-pattern";

import type { QuizQuestion, QuizQuestionOption } from "./Question/types";

export type MockQuestionLabels = {
  title: string;
  option: (number: number) => string;
  /** A sentence with `{{blank}}` where the gap goes. */
  blanksSentence: string;
  pair: (number: number) => string;
};

const makeOption = (
  questionId: string,
  number: number,
  optionText: string,
  isCorrect = number === 1,
): QuizQuestionOption => ({
  id: `${questionId}-option-${number}`,
  optionText,
  displayOrder: number,
  isStudentAnswer: false,
  studentAnswer: null,
  isCorrect,
  questionId,
});

// A new question for the quiz edit mode mock: the chosen type with placeholder title and answers,
// so it shows in the quiz right away. Nothing is saved.
export const createMockQuestion = (
  type: QuizQuestion["type"],
  labels: MockQuestionLabels,
): QuizQuestion => {
  const id = crypto.randomUUID();
  const numberedOptions = (count: number) =>
    Array.from({ length: count }, (_, index) => makeOption(id, index + 1, ""));
  const base: QuizQuestion = {
    id,
    type,
    // Empty, so the card shows its grey placeholder until the title is typed.
    title: "",
    solutionExplanation: null,
    passQuestion: false,
  };

  return match(type)
    .with("single_choice", "multiple_choice", () => ({ ...base, options: numberedOptions(3) }))
    .with("photo_question_single_choice", "photo_question_multiple_choice", () => ({
      ...base,
      // No picture yet: the card shows a drop area for one.
      photoS3Key: null,
      options: numberedOptions(3),
    }))
    .with("true_or_false", () => ({
      ...base,
      options: [makeOption(id, 1, "", true), makeOption(id, 2, "", false)],
    }))
    .with("fill_in_the_blanks_text", "fill_in_the_blanks_dnd", () => {
      const blankOption = makeOption(id, 1, labels.option(1), true);
      return {
        ...base,
        description: labels.blanksSentence.replace("{{blank}}", `<blank-answer-${blankOption.id}>`),
        options: [blankOption],
      };
    })
    .with("matching", () => ({
      ...base,
      matchingTargets: [labels.pair(1), labels.pair(2)],
      options: [
        { ...makeOption(id, 1, "", true), matchedWord: "" },
        { ...makeOption(id, 2, "", true), matchedWord: "" },
      ],
    }))
    .with("scale_1_5", () => ({
      ...base,
      options: Array.from({ length: 5 }, (_, index) =>
        makeOption(id, index + 1, String(index + 1), false),
      ),
    }))
    .with("brief_response", "detailed_response", () => base)
    .exhaustive();
};
