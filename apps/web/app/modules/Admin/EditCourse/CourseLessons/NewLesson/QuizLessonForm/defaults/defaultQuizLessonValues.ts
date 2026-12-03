import { ASSESSMENT_FEEDBACK_MODES, ASSESSMENT_ORDER_MODES } from "@repo/shared";

import type { QuizFeedbackRange } from "../QuizLessonForm.types";
import type { AssessmentFeedbackMode, AssessmentOrderMode } from "@repo/shared";

type QuizLessonProps = {
  thresholdScore: number;
  attemptsLimit: number;
  quizCooldownInHours: number;
  feedbackMode: AssessmentFeedbackMode;
  questionOrderMode: AssessmentOrderMode;
  answerOptionOrderMode: AssessmentOrderMode;
};

export const defaultQuizLessonValues: QuizLessonProps = {
  thresholdScore: 0,
  attemptsLimit: 1,
  quizCooldownInHours: 24,
  feedbackMode: ASSESSMENT_FEEDBACK_MODES.FULL,
  questionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
  answerOptionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
};

export const defaultQuizFeedbackRanges: QuizFeedbackRange[] = [
  { minPercent: 0, maxPercent: 49, message: "" },
  { minPercent: 50, maxPercent: 79, message: "" },
  { minPercent: 80, maxPercent: 100, message: "" },
];
