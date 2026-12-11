export const ARTICLE_READERS = {
  VISITOR: "an anonymous visitor",
  STUDENT: "a student",
  OTHER_CREATOR: "a content creator who is not the author",
  AUTHOR: "the authoring content creator",
  ADMIN: "an admin",
} as const;

export type ArticleReader = (typeof ARTICLE_READERS)[keyof typeof ARTICLE_READERS];

export const ARTICLE_STATES = {
  PUBLIC_PUBLISHED: "a public published article",
  PRIVATE_PUBLISHED: "a private published article",
  DRAFT: "a draft",
  ARCHIVED: "an archived article",
} as const;

export type ArticleState = (typeof ARTICLE_STATES)[keyof typeof ARTICLE_STATES];

export const READ_MODES = {
  READING: "reading",
  EDITING: "editing",
} as const;

export type ReadMode = (typeof READ_MODES)[keyof typeof READ_MODES];

export const READ_OUTCOMES = {
  SHOWN: "opens",
  NOT_FOUND: "does not find",
} as const;

export type ReadOutcome = (typeof READ_OUTCOMES)[keyof typeof READ_OUTCOMES];

export const ARTICLE_DETAIL_ACCESS_CASES: {
  reader: ArticleReader;
  state: ArticleState;
  mode: ReadMode;
  outcome: ReadOutcome;
}[] = [
  {
    reader: ARTICLE_READERS.VISITOR,
    state: ARTICLE_STATES.PUBLIC_PUBLISHED,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.SHOWN,
  },
  {
    reader: ARTICLE_READERS.VISITOR,
    state: ARTICLE_STATES.PRIVATE_PUBLISHED,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: ARTICLE_READERS.VISITOR,
    state: ARTICLE_STATES.DRAFT,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: ARTICLE_READERS.VISITOR,
    state: ARTICLE_STATES.DRAFT,
    mode: READ_MODES.EDITING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: ARTICLE_READERS.STUDENT,
    state: ARTICLE_STATES.PRIVATE_PUBLISHED,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.SHOWN,
  },
  {
    reader: ARTICLE_READERS.STUDENT,
    state: ARTICLE_STATES.DRAFT,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: ARTICLE_READERS.STUDENT,
    state: ARTICLE_STATES.DRAFT,
    mode: READ_MODES.EDITING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: ARTICLE_READERS.STUDENT,
    state: ARTICLE_STATES.ARCHIVED,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: ARTICLE_READERS.OTHER_CREATOR,
    state: ARTICLE_STATES.PRIVATE_PUBLISHED,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.SHOWN,
  },
  {
    reader: ARTICLE_READERS.AUTHOR,
    state: ARTICLE_STATES.DRAFT,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: ARTICLE_READERS.AUTHOR,
    state: ARTICLE_STATES.ARCHIVED,
    mode: READ_MODES.EDITING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: ARTICLE_READERS.ADMIN,
    state: ARTICLE_STATES.PRIVATE_PUBLISHED,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.SHOWN,
  },
  {
    reader: ARTICLE_READERS.ADMIN,
    state: ARTICLE_STATES.DRAFT,
    mode: READ_MODES.EDITING,
    outcome: READ_OUTCOMES.SHOWN,
  },
  {
    reader: ARTICLE_READERS.ADMIN,
    state: ARTICLE_STATES.ARCHIVED,
    mode: READ_MODES.READING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
  {
    reader: ARTICLE_READERS.ADMIN,
    state: ARTICLE_STATES.ARCHIVED,
    mode: READ_MODES.EDITING,
    outcome: READ_OUTCOMES.NOT_FOUND,
  },
];

export const FEATURE_ACCESS_OUTCOMES = {
  ALLOWED: "can read articles",
  REJECTED: "is turned away",
} as const;

export type FeatureAccessOutcome =
  (typeof FEATURE_ACCESS_OUTCOMES)[keyof typeof FEATURE_ACCESS_OUTCOMES];

export const ARTICLE_FEATURE_ACCESS_CASES: {
  reader: typeof ARTICLE_READERS.VISITOR | typeof ARTICLE_READERS.STUDENT;
  articlesEnabled: boolean;
  unregisteredUserArticlesAccessibility: boolean;
  outcome: FeatureAccessOutcome;
}[] = [
  {
    reader: ARTICLE_READERS.VISITOR,
    articlesEnabled: false,
    unregisteredUserArticlesAccessibility: true,
    outcome: FEATURE_ACCESS_OUTCOMES.REJECTED,
  },
  {
    reader: ARTICLE_READERS.VISITOR,
    articlesEnabled: true,
    unregisteredUserArticlesAccessibility: false,
    outcome: FEATURE_ACCESS_OUTCOMES.REJECTED,
  },
  {
    reader: ARTICLE_READERS.STUDENT,
    articlesEnabled: false,
    unregisteredUserArticlesAccessibility: true,
    outcome: FEATURE_ACCESS_OUTCOMES.REJECTED,
  },
  {
    reader: ARTICLE_READERS.STUDENT,
    articlesEnabled: true,
    unregisteredUserArticlesAccessibility: false,
    outcome: FEATURE_ACCESS_OUTCOMES.ALLOWED,
  },
];

export const ARTICLE_READ_ENDPOINTS = {
  LIST: "the article list",
  DETAILS: "article details",
  TABLE_OF_CONTENTS: "the table of contents",
} as const;

export type ArticleReadEndpoint =
  (typeof ARTICLE_READ_ENDPOINTS)[keyof typeof ARTICLE_READ_ENDPOINTS];
