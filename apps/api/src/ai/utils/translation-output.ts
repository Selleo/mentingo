import { load } from "cheerio";

const TRANSLATION_ITEM_SEPARATOR = "\n";
const HTML_TAG_PATTERN = /<[^>]+>/g;

export class TranslationStructureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TranslationStructureError";
  }
}

export const getTranslationContext = (
  metadata: string,
  sourceText: string,
  context: Record<string, string | undefined>,
) => {
  const isTitle = metadata.toLowerCase().includes("title");

  return Object.fromEntries(
    Object.entries(context).filter(([key, value]) => {
      if (!value || value === sourceText) return false;
      if (isTitle && key.toLowerCase().includes("description")) return false;
      return true;
    }),
  );
};

/** Partition rich lessons on complete top-level blocks without reserializing the source HTML. */
export function splitTranslationHtml(
  source: string,
  countTokens: (text: string) => number,
  budget: number,
): string[] {
  if (!/^\s*</.test(source) || countTokens(source) <= budget) return [source];

  const document = load(source, { xml: { xmlMode: false, withEndIndices: true } }, false);
  const blocks = document.root().contents().toArray();
  if (
    blocks.some(
      (node) => node.type !== "tag" && (node.type !== "text" || Boolean(node.data.trim())),
    )
  ) {
    return [source];
  }
  const ends = blocks.flatMap((node) =>
    node.type === "tag" && typeof node.endIndex === "number" ? [node.endIndex + 1] : [],
  );
  if (ends.length < 2) return [source];

  const segments: string[] = [];
  let start = 0;
  let previousEnd = 0;
  for (const end of ends) {
    if (previousEnd > start && countTokens(source.slice(start, end)) > budget) {
      segments.push(source.slice(start, previousEnd));
      start = previousEnd;
    }
    previousEnd = end;
  }
  segments.push(source.slice(start));
  return segments;
}

export function packTranslationBatches<Item>(
  items: Item[],
  maxItems: number,
  tokenBudget: number,
  tokensFor: (item: Item) => number,
): Item[][] {
  const batches: Item[][] = [];
  let current: Item[] = [];
  let tokens = 0;
  for (const item of items) {
    const itemTokens = tokensFor(item);
    if (current.length && (current.length >= maxItems || tokens + itemTokens > tokenBudget)) {
      batches.push(current);
      current = [];
      tokens = 0;
    }
    current.push(item);
    tokens += itemTokens;
  }
  if (current.length) batches.push(current);
  return batches;
}

const PLACEHOLDER_PATTERN = /\{\{[^{}]+\}\}|\[word\]/g;

export const validateTranslationStructure = (sourceText: string, translatedText: string) => {
  const sourceTags = sourceText.match(HTML_TAG_PATTERN) ?? [];
  const translatedTags = translatedText.match(HTML_TAG_PATTERN) ?? [];

  if (!sourceTags.length && translatedTags.length) {
    throw new TranslationStructureError("Plain-text translation unexpectedly contains HTML");
  }

  if (sourceTags.length && JSON.stringify(sourceTags) !== JSON.stringify(translatedTags)) {
    throw new TranslationStructureError("Translation did not preserve the source HTML structure");
  }

  const sourceContent = sourceTags.length ? load(sourceText).root().text() : sourceText;
  const targetContent = translatedTags.length ? load(translatedText).root().text() : translatedText;
  if (sourceContent.trim() && !targetContent.trim()) {
    throw new TranslationStructureError("Translation removed the source text");
  }
  const sourcePlaceholders = (sourceText.match(PLACEHOLDER_PATTERN) ?? []).sort();
  const translatedPlaceholders = (translatedText.match(PLACEHOLDER_PATTERN) ?? []).sort();
  if (JSON.stringify(sourcePlaceholders) !== JSON.stringify(translatedPlaceholders)) {
    throw new TranslationStructureError("Translation did not preserve the source placeholders");
  }
};

export const formatTranslationItem = (itemId: string, translation: string) =>
  `${itemId}${TRANSLATION_ITEM_SEPARATOR}${translation}`;

export const alignTranslationItems = (
  translations: string[],
  expectedItemIds: string[],
): string[] => {
  const expectedItemIdSet = new Set(expectedItemIds);
  const translationsByItemId = new Map<string, string>();

  for (const translation of translations) {
    const separatorIndex = translation.indexOf(TRANSLATION_ITEM_SEPARATOR);

    if (separatorIndex === -1) throw new Error("Translation output is missing its item ID");

    const itemId = translation.slice(0, separatorIndex);
    const translatedText = translation.slice(separatorIndex + TRANSLATION_ITEM_SEPARATOR.length);

    if (!expectedItemIdSet.has(itemId)) {
      throw new Error(`Translation output contains an unknown item ID: ${itemId}`);
    }

    if (translationsByItemId.has(itemId)) {
      throw new Error(`Translation output contains a duplicate item ID: ${itemId}`);
    }

    translationsByItemId.set(itemId, translatedText);
  }

  if (translationsByItemId.size !== expectedItemIds.length) {
    throw new Error(
      `Translation output item count mismatch: expected ${expectedItemIds.length}, received ${translationsByItemId.size}`,
    );
  }

  return expectedItemIds.map((itemId) => {
    const translation = translationsByItemId.get(itemId);

    if (translation === undefined) {
      throw new Error(`Translation output is missing item ID: ${itemId}`);
    }

    return translation;
  });
};
