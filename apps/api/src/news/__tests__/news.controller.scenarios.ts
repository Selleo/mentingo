export const NEWS_READERS = {
  VISITOR: "an anonymous visitor",
  STUDENT: "a student",
} as const;

export type NewsReader = (typeof NEWS_READERS)[keyof typeof NEWS_READERS];

export const READ_NEWS_STATES = {
  PUBLIC_PUBLISHED: "public published news",
  PRIVATE_PUBLISHED: "private published news",
  DRAFT: "a draft",
  ARCHIVED: "archived news",
} as const;

export type ReadNewsState = (typeof READ_NEWS_STATES)[keyof typeof READ_NEWS_STATES];

export const READ_OUTCOMES = {
  SHOWN: "sees",
  NOT_FOUND: "does not find",
} as const;

export type ReadOutcome = (typeof READ_OUTCOMES)[keyof typeof READ_OUTCOMES];

export const NEWS_DETAIL_ACCESS_CASES: {
  reader: NewsReader;
  state: ReadNewsState;
  outcome: ReadOutcome;
}[] = [
  {
    reader: NEWS_READERS.VISITOR,
    state: READ_NEWS_STATES.PUBLIC_PUBLISHED,
    outcome: READ_OUTCOMES.SHOWN,
  },
  {
    reader: NEWS_READERS.VISITOR,
    state: READ_NEWS_STATES.PRIVATE_PUBLISHED,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  { reader: NEWS_READERS.VISITOR, state: READ_NEWS_STATES.DRAFT, outcome: READ_OUTCOMES.NOT_FOUND },
  {
    reader: NEWS_READERS.VISITOR,
    state: READ_NEWS_STATES.ARCHIVED,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: NEWS_READERS.STUDENT,
    state: READ_NEWS_STATES.PUBLIC_PUBLISHED,
    outcome: READ_OUTCOMES.SHOWN,
  },
  {
    reader: NEWS_READERS.STUDENT,
    state: READ_NEWS_STATES.PRIVATE_PUBLISHED,
    outcome: READ_OUTCOMES.SHOWN,
  },
  { reader: NEWS_READERS.STUDENT, state: READ_NEWS_STATES.DRAFT, outcome: READ_OUTCOMES.NOT_FOUND },
  {
    reader: NEWS_READERS.STUDENT,
    state: READ_NEWS_STATES.ARCHIVED,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
];
