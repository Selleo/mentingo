export const BLANK_ANSWER_MARKER_REGEX = /<blank-answer-([^>]+)>/g;

const BLANK_ANSWER_TAG_REGEX = /(<\/?blank-answer-)([0-9a-f-]{36})(>)/gi;
const BLANK_ANSWER_ID_ELEMENT_REGEX = /(<blank-answer-id>\s*)([^<]*?)(\s*<\/blank-answer-id>)/gi;

/**
 * Points blank markers at other IDs. Markers are stored as unclosed `<blank-answer-ID>` tags, which
 * an HTML parser nests into each other, so they are rewritten as text and the rest stays as stored.
 */
export const rewriteBlankAnswerIds = (content: string, optionMap: Map<string, string>) => {
  const rewrite = (match: string, before: string, sourceId: string, after: string) => {
    const targetId = optionMap.get(sourceId.trim());
    return targetId ? `${before}${targetId}${after}` : match;
  };

  return content
    .replace(BLANK_ANSWER_ID_ELEMENT_REGEX, rewrite)
    .replace(BLANK_ANSWER_TAG_REGEX, rewrite);
};
