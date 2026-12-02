import type { ListPersonReferencesResponse } from "~/api/generated-api";

export type PersonLabel = ListPersonReferencesResponse["data"][number];
const references = /@person_\d+\b/g;

export function personText(text: string, people: PersonLabel[], fallback: string) {
  const labels = new Map(people.map((person) => [person.ref, person.displayName]));
  let visible = "";
  let offset = 0;
  const spans: {
    start: number;
    end: number;
    rawStart: number;
    rawEnd: number;
    ref: string;
    label: string;
  }[] = [];
  for (const entry of text.matchAll(references)) {
    const ref = entry[0];
    const rawStart = entry.index;
    visible += text.slice(offset, rawStart);
    const start = visible.length;
    const label = labels.get(ref) ?? fallback;
    visible += "@" + label;
    offset = rawStart + ref.length;
    spans.push({ start, end: visible.length, rawStart, rawEnd: offset, ref, label });
  }
  visible += text.slice(offset);
  function rawPosition(position: number, end: boolean) {
    let displacement = 0;
    for (const span of spans) {
      if (position <= span.start) break;
      if (position < span.end) return end ? span.rawEnd : span.rawStart;
      displacement = span.rawEnd - span.end;
    }
    return position + displacement;
  }
  function replace(start: number, end: number, replacement: string) {
    return (
      text.slice(0, rawPosition(start, false)) + replacement + text.slice(rawPosition(end, true))
    );
  }
  function edit(next: string, caret: number) {
    const maxPrefix = Math.min(visible.length, next.length, caret);
    let prefix = 0;
    while (prefix < maxPrefix && visible[prefix] === next[prefix]) prefix++;
    let previousEnd = visible.length;
    let nextEnd = next.length;
    while (
      previousEnd > prefix &&
      nextEnd > caret &&
      visible[previousEnd - 1] === next[nextEnd - 1]
    ) {
      previousEnd--;
      nextEnd--;
    }
    return replace(prefix, previousEnd, next.slice(prefix, nextEnd));
  }
  return { visible, spans, replace, edit };
}

export function mentionAtCaret(value: ReturnType<typeof personText>, caret: number) {
  const prefix = value.visible.slice(0, caret);
  const match = prefix.match(/(?:^|[\s([{])@([^@\r\n]*)$/u);
  if (!match) return;
  const start = prefix.lastIndexOf("@");
  if (value.spans.some((span) => start >= span.start && start < span.end)) return;
  return { start, end: caret, query: prefix.slice(start + 1) };
}

export function containsUnselectedPerson(text: string, people: PersonLabel[]) {
  const available = new Set(people.map((person) => person.ref));
  const unbound = text.replace(references, (ref) => (available.has(ref) ? " " : ref));
  return /(?:^|[\s([{])@(?:[\p{L}\p{N}_-]|$)/u.test(unbound);
}
