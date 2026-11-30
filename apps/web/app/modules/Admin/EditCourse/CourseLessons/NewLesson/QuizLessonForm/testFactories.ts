import { ASSESSMENT_FEEDBACK_MODES, ASSESSMENT_ORDER_MODES } from "@repo/shared";

import { defaultQuizFeedbackRanges } from "./defaults/defaultQuizLessonValues";

import type { QuizLessonFormValues } from "./validators/quizLessonFormSchema";

export const makeQuizLessonFormValues = (
  overrides: Partial<QuizLessonFormValues> = {},
): QuizLessonFormValues => ({
  title: "Quiz title",
  feedbackMode: ASSESSMENT_FEEDBACK_MODES.FULL,
  questionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
  answerOptionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
  feedbackRanges: defaultQuizFeedbackRanges,
  questions: [],
  ...overrides,
});
