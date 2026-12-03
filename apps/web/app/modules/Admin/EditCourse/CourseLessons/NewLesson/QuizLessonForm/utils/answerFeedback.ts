import { formatHtmlString } from "~/lib/formatters/formatHtmlString";

const toRichTextFeedback = (html: string | undefined) =>
  html && formatHtmlString(html) ? html : "";

export const normalizeQuestionAnswerFeedback = <
  Question extends { correctFeedback?: string; incorrectFeedback?: string },
>(
  question: Question,
): Question => ({
  ...question,
  correctFeedback: toRichTextFeedback(question.correctFeedback),
  incorrectFeedback: toRichTextFeedback(question.incorrectFeedback),
});
