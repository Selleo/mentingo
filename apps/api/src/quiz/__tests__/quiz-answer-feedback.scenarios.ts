import { ASSESSMENT_FEEDBACK_MODES, SUPPORTED_LANGUAGES } from "@repo/shared";

export const QUIZ_LANGUAGES = {
  BASE: SUPPORTED_LANGUAGES.EN,
  TRANSLATION: SUPPORTED_LANGUAGES.PL,
} as const;

export const TRANSLATION_PREFIX = "pl ";

export const ANSWERED_QUESTION = {
  title: "Which city is the capital of France?",
  correctFeedback: "<p>Well done, Paris it is.</p>",
  incorrectFeedback: "<p>Not quite, the capital of France is Paris.</p>",
  options: [
    { optionText: "Paris", isCorrect: true, feedback: "Paris has been the capital since 987." },
    { optionText: "Rome", isCorrect: false, feedback: "Rome is the capital of Italy." },
    { optionText: "Berlin", isCorrect: false, feedback: "" },
  ],
} as const;

export const OPTION_TEXTS = {
  CORRECT: "Paris",
  WRONG_WITH_FEEDBACK: "Rome",
  WRONG_WITHOUT_FEEDBACK: "Berlin",
} as const;

export const ANSWER_OUTCOMES = {
  CORRECT: "correct",
  INCORRECT: "incorrect",
} as const;

export const DELIVERED_ANSWER_SCENARIOS = [
  {
    outcome: ANSWER_OUTCOMES.CORRECT,
    pickedOption: OPTION_TEXTS.CORRECT,
    expectedQuestionFeedback: ANSWERED_QUESTION.correctFeedback,
    expectedOptionFeedback: ANSWERED_QUESTION.options[0].feedback,
  },
  {
    outcome: ANSWER_OUTCOMES.INCORRECT,
    pickedOption: OPTION_TEXTS.WRONG_WITH_FEEDBACK,
    expectedQuestionFeedback: ANSWERED_QUESTION.incorrectFeedback,
    expectedOptionFeedback: ANSWERED_QUESTION.options[1].feedback,
  },
  {
    outcome: ANSWER_OUTCOMES.INCORRECT,
    pickedOption: OPTION_TEXTS.WRONG_WITHOUT_FEEDBACK,
    expectedQuestionFeedback: ANSWERED_QUESTION.incorrectFeedback,
    expectedOptionFeedback: null,
  },
] as const;

export const HIDDEN_FEEDBACK_SCENARIOS = [
  {
    description: "the quiz shows the score only",
    feedbackMode: ASSESSMENT_FEEDBACK_MODES.SCORE_ONLY,
    quizFeedbackEnabled: true,
  },
  {
    description: "the quiz shows no feedback",
    feedbackMode: ASSESSMENT_FEEDBACK_MODES.NONE,
    quizFeedbackEnabled: true,
  },
  {
    description: "quiz feedback is turned off for the course",
    feedbackMode: ASSESSMENT_FEEDBACK_MODES.FULL,
    quizFeedbackEnabled: false,
  },
] as const;
