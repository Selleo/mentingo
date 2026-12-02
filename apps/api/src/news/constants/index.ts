import type { SupportedLanguages } from "@repo/shared";

export const baseNewsTitle = {
  en: "Untitled News",
  pl: "Aktualności bez tytułu",
  de: "Unbenannte Nachricht",
  lt: "Nenurodytos naujienos",
  cs: "Nezařazené zprávy",
  es: "Noticia sin título",
  fr: "Actualité sans titre",
} satisfies Record<SupportedLanguages, string>;

/** The news feed shows a larger first page, so later pages start after it. */
export const NEWS_PAGE_SIZES = {
  FIRST_PAGE: 7,
  LATER_PAGES: 9,
} as const;

export const NEWS_SORT_COLUMNS = {
  PUBLISHED_AT: "publishedAt",
  CREATED_AT: "createdAt",
} as const;

export const NEWS_ADJACENT_DIRECTIONS = {
  NEXT: "next",
  PREVIOUS: "previous",
} as const;

export const NEWS_COVER_FIELD_PREFIX = "cover.";

export const NEWS_RESOURCE_ID_REGEX = /news-resource\/([0-9a-fA-F-]{36})/;
