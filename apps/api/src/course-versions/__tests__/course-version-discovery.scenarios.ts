import { LESSON_TYPES } from "@repo/shared";

export const TWO_CONTENT_LESSONS = [[LESSON_TYPES.CONTENT, LESSON_TYPES.CONTENT]];

export const SEARCHED_LESSON_TITLE = "Zebrafish handling";

export const SEARCH_QUERY = "zebrafish";

export const SEARCH_METHODS = {
  KEYWORD: "keyword",
  SEMANTIC: "semantic",
} as const;

export const SEARCH_CASES = [
  { method: SEARCH_METHODS.KEYWORD, learnerLessons: false },
  { method: SEARCH_METHODS.KEYWORD, learnerLessons: true },
  { method: SEARCH_METHODS.SEMANTIC, learnerLessons: false },
  { method: SEARCH_METHODS.SEMANTIC, learnerLessons: true },
];
