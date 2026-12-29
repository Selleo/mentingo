import { LESSON_TYPES } from "@repo/shared";
import { describe, expect, it } from "vitest";

import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";
import { getBlankAnswerIds } from "~/utils/blankAnswerMarkers";

import { makeAnswer, toQuizContent, toQuizForm } from "./quizAuthoring";

import type { Lesson } from "~/modules/Admin/EditCourse/EditCourse.types";

const quiz: Lesson = {
  id: "c2e0dd70-e17f-46a5-98fa-2a7ed0b1167d",
  updatedAt: "2026-01-15T00:00:00Z",
  title: "Countries",
  type: LESSON_TYPES.QUIZ,
  description: "",
  displayOrder: 1,
  questions: [],
};

describe("inline quiz read and write models", () => {
  it("uses the stored IDs on the first write and after a reorder, omitting temporary image URLs", () => {
    const first = { ...makeAnswer(1, "Poland", true), feedback: "Correct" };
    const second = makeAnswer(2, "Spain");
    const id = crypto.randomUUID();
    const form = toQuizForm({
      ...quiz,
      questions: [
        {
          id,
          sortableId: "temporary",
          title: "Where is Warsaw?",
          displayOrder: 1,
          type: QuestionType.PHOTO_QUESTION_SINGLE_CHOICE,
          photoS3Key: "photos/poland.png",
          photoS3SingedUrl: "https://example.test/temporary",
          options: [first, second],
        },
      ],
    });
    expect(form.questions[0].sortableId).toBe(id);
    expect(form.questions[0].photoS3SingedUrl).toContain("temporary");
    form.questions[0].options?.reverse();
    const [saved] = toQuizContent(form).questions;
    expect(saved).toMatchObject({
      id,
      photoS3Key: "photos/poland.png",
      options: [
        { id: second.id, displayOrder: 1, isCorrect: false },
        { id: first.id, displayOrder: 2, isCorrect: true, feedback: "Correct" },
      ],
    });
    expect(saved).not.toHaveProperty("sortableId");
    expect(saved).not.toHaveProperty("photoS3SingedUrl");
    expect(saved.options?.[0]).not.toHaveProperty("sortableId");
  });

  it.each([QuestionType.FILL_IN_THE_BLANKS_TEXT, QuestionType.FILL_IN_THE_BLANKS_DND])(
    "converts legacy placeholders once and keeps marker identity independent of word order for %s",
    (type) => {
      const first = makeAnswer(1, "Warsaw", true);
      const second = makeAnswer(2, "Poland", true);
      const distractor = makeAnswer(3, "Rome");
      const form = toQuizForm({
        ...quiz,
        questions: [
          {
            title: "Complete the sentence",
            sortableId: crypto.randomUUID(),
            displayOrder: 1,
            type,
            description: "[word] is in [word].",
            options: [
              first,
              second,
              ...(type === QuestionType.FILL_IN_THE_BLANKS_DND ? [distractor] : []),
            ],
          },
        ],
      });
      const question = form.questions[0];
      expect(getBlankAnswerIds(question.description)).toEqual([first.id, second.id]);
      question.options?.reverse();
      const [saved] = toQuizContent(form).questions;
      expect(getBlankAnswerIds(saved.description)).toEqual([first.id, second.id]);
      expect(saved.options?.filter(({ isCorrect }) => isCorrect).map(({ id }) => id)).toEqual([
        second.id,
        first.id,
      ]);
      expect(toQuizContent(form).questions[0].id).toBe(saved.id);
    },
  );

  it("clears feedback explicitly without reintroducing default grade bands on a saved quiz", () => {
    const form = toQuizForm({
      ...quiz,
      questions: [
        {
          title: "Capital of Poland",
          type: QuestionType.TRUE_OR_FALSE,
          sortableId: crypto.randomUUID(),
          displayOrder: 1,
          correctFeedback: "<p></p>",
          incorrectFeedback: "Try again",
          options: [{ ...makeAnswer(1, "Warsaw", true), feedback: "" }],
        },
      ],
    });
    const output = toQuizContent(form);
    expect(output.feedbackRanges).toEqual([]);
    expect(output.questions[0]).toMatchObject({
      correctFeedback: "",
      incorrectFeedback: "Try again",
      options: [{ feedback: "" }],
    });
  });
});
