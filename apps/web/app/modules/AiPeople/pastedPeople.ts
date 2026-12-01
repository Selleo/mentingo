import type { PersonSelection } from "./personContext";

// Only an explicit @ at a word boundary starts a lookup. Email addresses stay ordinary text.
const mentionStart = /(?<![\p{L}\p{M}\p{N}_.+%-])@([\p{L}\p{M}\p{N}'’-]+)/gu;

function pastedMentions(text: string, preceding: string) {
  return [...text.matchAll(mentionStart)].filter(
    (match) => match.index !== 0 || !/[\p{L}\p{M}\p{N}_.+%-]$/u.test(preceding),
  );
}

export const hasPastedMention = (text: string, preceding: string) =>
  pastedMentions(text, preceding).length > 0;

export async function resolvePastedPeople(
  text: string,
  selection: PersonSelection,
  signal: AbortSignal,
  preceding = "",
) {
  const searches = new Map<string, Awaited<ReturnType<PersonSelection["search"]>>>();
  const bindings = new Map<string, string>();
  let raw = "";
  let offset = 0;
  let firstUnresolvedEnd: number | undefined;
  for (const match of pastedMentions(text, preceding)) {
    if (match.index < offset) continue;
    const term = match[1];
    let candidates = searches.get(term);
    if (!candidates) {
      candidates = await selection.search(term.slice(0, 100), signal);
      searches.set(term, candidates);
    }
    signal.throwIfAborted();
    const tail = text.slice(match.index + 1);
    const matches = candidates
      .filter(
        ({ displayName }) =>
          tail
            .slice(0, displayName.length)
            .localeCompare(displayName, undefined, { sensitivity: "accent" }) === 0 &&
          !/^[\p{L}\p{M}\p{N}'’_-]/u.test(tail.slice(displayName.length)),
      )
      .sort((left, right) => right.displayName.length - left.displayName.length);
    const best = matches[0];
    // Core returns a bounded page. A full page cannot establish uniqueness.
    if (
      !best ||
      candidates.length >= 20 ||
      matches[1]?.displayName.length === best.displayName.length
    ) {
      firstUnresolvedEnd ??= match.index + 1 + (best?.displayName.length ?? term.length);
      continue;
    }
    let ref = bindings.get(best.id);
    if (!ref) {
      ref = (await selection.bind(best.id)).ref;
      signal.throwIfAborted();
      bindings.set(best.id, ref);
    }
    raw += text.slice(offset, match.index) + ref;
    offset = match.index + 1 + best.displayName.length;
  }
  return { raw: raw + text.slice(offset), firstUnresolvedEnd };
}
