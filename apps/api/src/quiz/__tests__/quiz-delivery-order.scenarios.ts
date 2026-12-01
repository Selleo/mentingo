import { ASSESSMENT_ORDER_MODES, SUPPORTED_LANGUAGES } from "@repo/shared";

// Large enough that a shuffle matching the author's order by chance is negligible (1 in 8!).
export const QUIZ_SIZE = {
  QUESTION_COUNT: 8,
  OPTION_COUNT: 5,
} as const;

export const QUIZ_LANGUAGES = {
  BASE: SUPPORTED_LANGUAGES.EN,
  TRANSLATION: SUPPORTED_LANGUAGES.PL,
} as const;

export const EXPECTED_ORDERS = {
  AUTHOR_ORDER: "author_order",
  SHUFFLED: "shuffled",
} as const;

export const DELIVERY_ORDER_SCENARIOS = [
  {
    description: "keeps the author's order when neither setting is on",
    questionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
    answerOptionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
    expectedQuestionOrder: EXPECTED_ORDERS.AUTHOR_ORDER,
    expectedOptionOrder: EXPECTED_ORDERS.AUTHOR_ORDER,
  },
  {
    description: "shuffles only the questions",
    questionOrderMode: ASSESSMENT_ORDER_MODES.RANDOM,
    answerOptionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
    expectedQuestionOrder: EXPECTED_ORDERS.SHUFFLED,
    expectedOptionOrder: EXPECTED_ORDERS.AUTHOR_ORDER,
  },
  {
    description: "shuffles only the answer options",
    questionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
    answerOptionOrderMode: ASSESSMENT_ORDER_MODES.RANDOM,
    expectedQuestionOrder: EXPECTED_ORDERS.AUTHOR_ORDER,
    expectedOptionOrder: EXPECTED_ORDERS.SHUFFLED,
  },
  {
    description: "shuffles both the questions and the answer options",
    questionOrderMode: ASSESSMENT_ORDER_MODES.RANDOM,
    answerOptionOrderMode: ASSESSMENT_ORDER_MODES.RANDOM,
    expectedQuestionOrder: EXPECTED_ORDERS.SHUFFLED,
    expectedOptionOrder: EXPECTED_ORDERS.SHUFFLED,
  },
] as const;

export const TRANSLATED_ORDER_CHANGE_SCENARIOS = [
  { setting: "questionOrderMode" },
  { setting: "answerOptionOrderMode" },
] as const;
