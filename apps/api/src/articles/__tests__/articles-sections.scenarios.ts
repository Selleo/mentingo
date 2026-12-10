export const SECTION_PLACEHOLDER_CASES = [
  { language: "en", placeholder: "Untitled section" },
  { language: "pl", placeholder: "Sekcja bez tytułu" },
  { language: "de", placeholder: "Unbenannter Abschnitt" },
] as const;

export const SECTION_LANGUAGE_CHANGES = {
  ADD_EXISTING: "adding a language the section already has",
  REMOVE_BASE: "removing the base language",
  REMOVE_ONLY: "removing the only language",
  REMOVE_MISSING: "removing a language the section does not have",
} as const;

export type SectionLanguageChange =
  (typeof SECTION_LANGUAGE_CHANGES)[keyof typeof SECTION_LANGUAGE_CHANGES];

export const SECTION_LANGUAGE_REJECTION_CASES: {
  change: SectionLanguageChange;
  locales: readonly ("en" | "pl")[];
  error: string;
}[] = [
  {
    change: SECTION_LANGUAGE_CHANGES.ADD_EXISTING,
    locales: ["en", "pl"],
    error: "adminArticleView.toast.languageAlreadyExists",
  },
  {
    change: SECTION_LANGUAGE_CHANGES.REMOVE_BASE,
    locales: ["en", "pl"],
    error: "adminArticleView.toast.cannotRemoveBaseLanguage",
  },
  {
    change: SECTION_LANGUAGE_CHANGES.REMOVE_ONLY,
    locales: ["en"],
    error: "adminArticleView.toast.minimumLanguageError",
  },
  {
    change: SECTION_LANGUAGE_CHANGES.REMOVE_MISSING,
    locales: ["en"],
    error: "adminArticleView.toast.invalidLanguageError",
  },
];

export const SECTION_UPDATE_REJECTION_CASES = [
  { update: "has no translations", translations: [] },
  {
    update: "repeats a language",
    translations: [
      { language: "en", title: "First" },
      { language: "en", title: "Second" },
    ],
  },
  { update: "changes no title", translations: [{ language: "en" }] },
] as const;
