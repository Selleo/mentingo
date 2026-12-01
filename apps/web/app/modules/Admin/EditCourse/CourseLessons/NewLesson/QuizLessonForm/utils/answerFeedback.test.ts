import { describe, expect, it } from "vitest";

import { normalizeQuestionAnswerFeedback } from "./answerFeedback";

describe("normalizeQuestionAnswerFeedback", () => {
  it.each([
    { editorValue: undefined, savedValue: "" },
    { editorValue: "", savedValue: "" },
    { editorValue: "<p></p>", savedValue: "" },
    { editorValue: "<p>   </p>", savedValue: "" },
    { editorValue: "<p>Well done</p>", savedValue: "<p>Well done</p>" },
  ])("saves $editorValue as $savedValue", ({ editorValue, savedValue }) => {
    expect(
      normalizeQuestionAnswerFeedback({
        title: "Question",
        correctFeedback: editorValue,
        incorrectFeedback: editorValue,
      }),
    ).toEqual({ title: "Question", correctFeedback: savedValue, incorrectFeedback: savedValue });
  });
});
