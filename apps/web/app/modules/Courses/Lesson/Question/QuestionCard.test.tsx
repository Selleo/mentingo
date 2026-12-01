import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";

import { QuestionCard } from "./QuestionCard";

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("QuestionCard title", () => {
  it.each([
    '<img src="invalid" onerror="alert(document.cookie)">',
    '<svg onload="alert(1)"></svg>',
    '<a href="javascript:alert(1)">Open</a>',
  ])("sanitizes stored or generated title markup: %s", (title) => {
    const { container } = render(
      <QuestionCard questionNumber={1} questionType="singleChoice" title={title}>
        <button type="button">Answer</button>
      </QuestionCard>,
    );

    expect(container.querySelector("img, svg, a, script")).toBeNull();
    expect(screen.getByRole("button", { name: "Answer" })).toBeVisible();
  });

  it("preserves basic formatting and mathematical text", () => {
    const { container } = render(
      <QuestionCard
        questionNumber={1}
        questionType="singleChoice"
        title={
          '<strong onclick="alert(1)" style="color:red">Is 2 &lt; 3 &amp; 4 &gt; 1?</strong><br><em>Explain.</em>'
        }
      >
        Answer
      </QuestionCard>,
    );

    expect(screen.getByText("Is 2 < 3 & 4 > 1?").tagName).toBe("STRONG");
    expect(screen.getByText("Explain.").tagName).toBe("EM");
    expect(container.querySelector("br")).not.toBeNull();
    expect(container.querySelector("[onclick], [style]")).toBeNull();
  });
});

describe("QuestionCard review badge", () => {
  it.each([
    { isAwaitingReview: true, count: 1 },
    { isAwaitingReview: false, count: 0 },
  ])(
    "renders $count awaiting review badges when isAwaitingReview is $isAwaitingReview",
    ({ isAwaitingReview, count }) => {
      render(
        <QuestionCard
          questionNumber={1}
          questionType="oneOrTwoWordSentence"
          title="Explain"
          isAwaitingReview={isAwaitingReview}
        >
          Answer
        </QuestionCard>,
      );

      expect(screen.queryAllByText("progressBadge.awaitingReview")).toHaveLength(count);
    },
  );
});

describe("QuestionCard reviewer feedback", () => {
  it("shows awarded points and the reviewer comment as text", () => {
    render(
      <QuestionCard
        questionNumber={1}
        questionType="threeOrFiveWordSentence"
        title="Explain"
        reviewerFeedback={{ awardedPoints: 2, maximumPoints: 3, comment: "Good <b>point</b>" }}
      >
        Answer
      </QuestionCard>,
    );

    expect(screen.getByText("quizGrading.points")).toBeVisible();
    expect(screen.getByText("Good <b>point</b>")).toBeVisible();
  });

  it("omits an empty comment and renders nothing without feedback", () => {
    const { rerender } = render(
      <QuestionCard
        questionNumber={1}
        questionType="threeOrFiveWordSentence"
        title="Explain"
        reviewerFeedback={{ awardedPoints: 0, maximumPoints: 1, comment: "" }}
      >
        Answer
      </QuestionCard>,
    );

    expect(screen.getByText("quizGrading.points")).toBeVisible();
    expect(screen.queryByTestId("learning-reviewer-feedback-comment")).toBeNull();

    rerender(
      <QuestionCard questionNumber={1} questionType="threeOrFiveWordSentence" title="Explain">
        Answer
      </QuestionCard>,
    );

    expect(screen.queryByText("quizGrading.points")).toBeNull();
  });
});

describe("QuestionCard answer feedback", () => {
  const questionId = "question-1";

  it("shows the author's message for the graded answer as rich text", async () => {
    render(
      <QuestionCard
        questionNumber={1}
        questionType="singleChoice"
        title="Pick one"
        questionId={questionId}
        answerFeedback="<p>Well done, <strong>Paris</strong> it is.</p>"
      >
        Answer
      </QuestionCard>,
    );

    const feedback = await screen.findByTestId(LEARNING_HANDLES.questionAnswerFeedback(questionId));

    expect(feedback).toHaveTextContent("Well done, Paris it is.");
    expect(feedback.querySelector("strong")).not.toBeNull();
  });

  it.each([{ answerFeedback: null }, { answerFeedback: undefined }, { answerFeedback: "" }])(
    "renders no message when the answer feedback is $answerFeedback",
    ({ answerFeedback }) => {
      render(
        <QuestionCard
          questionNumber={1}
          questionType="singleChoice"
          title="Pick one"
          questionId={questionId}
          answerFeedback={answerFeedback}
        >
          Answer
        </QuestionCard>,
      );

      expect(screen.queryByTestId(LEARNING_HANDLES.questionAnswerFeedback(questionId))).toBeNull();
    },
  );
});
