export const ARTICLE_CHANGES = {
  CREATE_SECTION: "creating a section",
  RENAME_SECTION: "renaming a section",
  ADD_SECTION_LANGUAGE: "adding a section language",
  REMOVE_SECTION_LANGUAGE: "removing a section language",
  DELETE_SECTION: "deleting a section",
  CREATE_ARTICLE: "creating an article",
  UPDATE_ARTICLE: "updating an article",
  ADD_ARTICLE_LANGUAGE: "adding an article language",
  REMOVE_ARTICLE_LANGUAGE: "removing an article language",
  DELETE_ARTICLE: "deleting an article",
} as const;

export type ArticleChange = (typeof ARTICLE_CHANGES)[keyof typeof ARTICLE_CHANGES];

export const ARTICLE_CHANGE_EVENT_CASES = [
  {
    change: ARTICLE_CHANGES.CREATE_SECTION,
    eventType: "CreateArticleSectionEvent",
    payloadKey: "articleSectionCreationData",
  },
  {
    change: ARTICLE_CHANGES.RENAME_SECTION,
    eventType: "UpdateArticleSectionEvent",
    payloadKey: "articleSectionUpdateData",
  },
  {
    change: ARTICLE_CHANGES.ADD_SECTION_LANGUAGE,
    eventType: "CreateSectionLanguageEvent",
    payloadKey: "articleSectionUpdateData",
  },
  {
    change: ARTICLE_CHANGES.REMOVE_SECTION_LANGUAGE,
    eventType: "DeleteSectionLanguageEvent",
    payloadKey: "articleSectionUpdateData",
  },
  {
    change: ARTICLE_CHANGES.DELETE_SECTION,
    eventType: "DeleteArticleSectionEvent",
    payloadKey: "articleSectionDeleteData",
  },
  {
    change: ARTICLE_CHANGES.CREATE_ARTICLE,
    eventType: "CreateArticleEvent",
    payloadKey: "articleCreationData",
  },
  {
    change: ARTICLE_CHANGES.UPDATE_ARTICLE,
    eventType: "UpdateArticleEvent",
    payloadKey: "articleUpdateData",
  },
  {
    change: ARTICLE_CHANGES.ADD_ARTICLE_LANGUAGE,
    eventType: "CreateArticleLanguageEvent",
    payloadKey: "articleUpdateData",
  },
  {
    change: ARTICLE_CHANGES.REMOVE_ARTICLE_LANGUAGE,
    eventType: "DeleteArticleLanguageEvent",
    payloadKey: "articleUpdateData",
  },
  {
    change: ARTICLE_CHANGES.DELETE_ARTICLE,
    eventType: "DeleteArticleEvent",
    payloadKey: "articleDeleteData",
  },
] as const;

export const UNRECORDED_CHANGES = {
  SAME_SECTION_TITLE: "renaming a section to its current title",
  REJECTED_ARTICLE_UPDATE: "an article update that is rejected",
  FOREIGN_ARTICLE_DELETE: "a content creator deleting another author's article",
} as const;

export type UnrecordedChange = (typeof UNRECORDED_CHANGES)[keyof typeof UNRECORDED_CHANGES];

export const UNRECORDED_CHANGE_CASES = [
  { change: UNRECORDED_CHANGES.SAME_SECTION_TITLE, status: 200 },
  { change: UNRECORDED_CHANGES.REJECTED_ARTICLE_UPDATE, status: 400 },
  { change: UNRECORDED_CHANGES.FOREIGN_ARTICLE_DELETE, status: 400 },
] as const;
