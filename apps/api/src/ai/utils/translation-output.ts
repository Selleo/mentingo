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

/** Lift only context present with exactly the same value in every item. */
export function commonTranslationContext(contexts: Record<string, string | undefined>[]) {
  const [first, ...others] = contexts;
  if (!first || !others.length) return {};

  return Object.fromEntries(
    Object.entries(first).filter(
      ([key, value]) => value && others.every((context) => context[key] === value),
    ),
  );
}

export const restoreTranslationStructure = (sourceText: string, translatedText: string) => {
  const sourceTags = sourceText.match(HTML_TAG_PATTERN) ?? [];
  let position = 0;
  const restored = translatedText.replace(HTML_TAG_PATTERN, (tag) => {
    if (!sourceTags.length) {
      throw new TranslationStructureError("Plain-text translation unexpectedly contains HTML");
    }
    const original = sourceTags[position++];
    if (original === tag) return tag;
    // Recover only an omitted positional index on the exact same authoring block.
    if (
      original?.includes(' data-authoring-block-id="') &&
      original.replace(/ data-block-index="[0-9]+"/, "") === tag
    )
      return original;
    throw new TranslationStructureError("Translation did not preserve the source HTML structure");
  });
  if (position !== sourceTags.length) {
    throw new TranslationStructureError("Translation did not preserve the source HTML structure");
  }
  return restored;
};

export const formatTranslationItem = (itemId: string, translation: string) =>
  `${itemId}${TRANSLATION_ITEM_SEPARATOR}${translation}`;

export class TranslationAlignmentError extends Error {}

export const alignTranslationItems = (
  translations: string[],
  expectedItemIds: string[],
): string[] => {
  const expectedItemIdSet = new Set(expectedItemIds);
  const translationsByItemId = new Map<string, string>();

  for (const translation of translations) {
    const separatorIndex = translation.indexOf(TRANSLATION_ITEM_SEPARATOR);

    if (separatorIndex === -1)
      throw new TranslationAlignmentError("Translation output is missing its item ID");

    const itemId = translation.slice(0, separatorIndex);
    const translatedText = translation.slice(separatorIndex + TRANSLATION_ITEM_SEPARATOR.length);

    if (!expectedItemIdSet.has(itemId)) {
      throw new TranslationAlignmentError(
        `Translation output contains an unknown item ID: ${itemId}`,
      );
    }

    if (translationsByItemId.has(itemId)) {
      throw new TranslationAlignmentError(
        `Translation output contains a duplicate item ID: ${itemId}`,
      );
    }

    translationsByItemId.set(itemId, translatedText);
  }

  if (translationsByItemId.size !== expectedItemIds.length) {
    throw new TranslationAlignmentError(
      `Translation output item count mismatch: expected ${expectedItemIds.length}, received ${translationsByItemId.size}`,
    );
  }

  return expectedItemIds.map((itemId) => {
    const translation = translationsByItemId.get(itemId);

    if (translation === undefined) {
      throw new TranslationAlignmentError(`Translation output is missing item ID: ${itemId}`);
    }

    return translation;
  });
};
