export const ARTICLE_PLACEHOLDER_CASES = [
  { language: "en", placeholder: "Untitled Article" },
  { language: "pl", placeholder: "Artykuł bez tytułu" },
  { language: "fr", placeholder: "Article sans titre" },
] as const;

export const ARTICLE_LANGUAGE_CHANGES = {
  ADD_EXISTING: "adding a language the article already has",
  REMOVE_BASE: "removing the base language",
  REMOVE_ONLY: "removing the only language",
  REMOVE_MISSING: "removing a language the article does not have",
} as const;

export type ArticleLanguageChange =
  (typeof ARTICLE_LANGUAGE_CHANGES)[keyof typeof ARTICLE_LANGUAGE_CHANGES];

export const ARTICLE_LANGUAGE_REJECTION_CASES: {
  change: ArticleLanguageChange;
  locales: readonly ("en" | "pl")[];
  error: string;
}[] = [
  {
    change: ARTICLE_LANGUAGE_CHANGES.ADD_EXISTING,
    locales: ["en", "pl"],
    error: "adminArticleView.toast.languageAlreadyExists",
  },
  {
    change: ARTICLE_LANGUAGE_CHANGES.REMOVE_BASE,
    locales: ["en", "pl"],
    error: "adminArticleView.toast.cannotRemoveBaseLanguage",
  },
  {
    change: ARTICLE_LANGUAGE_CHANGES.REMOVE_ONLY,
    locales: ["en"],
    error: "adminArticleView.toast.minimumLanguageError",
  },
  {
    change: ARTICLE_LANGUAGE_CHANGES.REMOVE_MISSING,
    locales: ["en"],
    error: "adminArticleView.toast.invalidLanguageError",
  },
];

export const ARTICLE_UPDATE_REJECTION_CASES = [
  { update: "changes nothing", translations: [] },
  {
    update: "repeats a language",
    translations: [
      { language: "en", title: "First" },
      { language: "en", title: "Second" },
    ],
  },
  {
    update: "blanks the title of a published article",
    translations: [{ language: "en", title: "   " }],
  },
  {
    update: "adds a language to a published article without a title",
    translations: [{ language: "pl", summary: "Tylko streszczenie" }],
  },
] as const;

export const ARTICLE_WRITE_ACTIONS = {
  UPDATE: "update",
  DELETE: "delete",
  ADD_LANGUAGE: "add a language to",
  REMOVE_LANGUAGE: "remove a language from",
  UPLOAD: "upload a file to",
  PREVIEW: "preview",
} as const;

export type ArticleWriteAction = (typeof ARTICLE_WRITE_ACTIONS)[keyof typeof ARTICLE_WRITE_ACTIONS];

export const FORBIDDEN_AUTHORS = {
  VISITOR: "an anonymous visitor",
  STUDENT: "a student",
  TRAINER: "a trainer",
} as const;

export type ForbiddenAuthor = (typeof FORBIDDEN_AUTHORS)[keyof typeof FORBIDDEN_AUTHORS];

export const FORBIDDEN_AUTHOR_CASES = [
  { author: FORBIDDEN_AUTHORS.VISITOR, status: 401 },
  { author: FORBIDDEN_AUTHORS.STUDENT, status: 403 },
  { author: FORBIDDEN_AUTHORS.TRAINER, status: 403 },
] as const;
