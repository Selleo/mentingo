import { SEMANTIC_SEARCH_MAX_CHUNKS } from "./semantic-search-index.constants";

import type { MatchRow } from "./global-search.types";
import type { VideoCueOffset } from "./semantic-search-index.types";
import type { TranscriptTrack } from "src/file/transcripts/transcript.schema";

export function videoPassages(track: TranscriptTrack) {
  // Keep the previous capacity for long recordings that would exceed the index budget.
  const compact = groupCues(track, 15000, 800, true);
  if (compact.length <= SEMANTIC_SEARCH_MAX_CHUNKS) return compact;
  const extended = groupCues(track, 45000, 2200, false);
  if (extended.length > SEMANTIC_SEARCH_MAX_CHUNKS) throw new Error("Too many video passages");
  return extended;
}

function groupCues(
  track: TranscriptTrack,
  windowMs: number,
  maxCharacters: number,
  overlap: boolean,
) {
  const passages: { cues: VideoCueOffset[]; content: string }[] = [];
  const { segments } = track;
  let start = 0;
  while (start < segments.length) {
    const first = segments[start];
    const cues = [{ startMs: first.startMs, offset: 0 }];
    let content = first.text;
    let next = start + 1;
    while (next < segments.length) {
      const segment = segments[next];
      if (
        segment.startMs - first.startMs >= windowMs ||
        content.length + segment.text.length >= maxCharacters
      )
        break;
      cues.push({ startMs: segment.startMs, offset: content.length + 1 });
      content += " " + segment.text;
      next++;
    }
    passages.push({ cues, content });
    if (next === segments.length || passages.length > SEMANTIC_SEARCH_MAX_CHUNKS) break;
    // Overlap only when both boundary cues fit. Otherwise a long pause
    // would cause the last cue to be indexed again on its own.
    const previous = segments[next - 1];
    const canOverlap =
      overlap &&
      cues.length > 1 &&
      segments[next].startMs - previous.startMs < windowMs &&
      previous.text.length + segments[next].text.length < maxCharacters;
    start = canOverlap ? next - 1 : next;
  }
  return passages;
}

/** Keep the embedding passage intact, but link a quoted passage to the cue where it begins. */
export function resolveVideoCue(
  { videoCues, ...match }: MatchRow & { videoCues?: VideoCueOffset[] | null },
  query: string,
): MatchRow {
  const text = match.matchedPassage;
  if (!match.matchedVideo || !text || !videoCues?.length) return match;

  const terms = query.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
  const words = Array.from(text.matchAll(/[\p{L}\p{N}_]+/gu));
  const first = words.findIndex((_word, index) =>
    terms.every((term, position) => words[index + position]?.[0].toLowerCase().startsWith(term)),
  );
  if (first < 0 || !terms.length) return { ...match, matchedPassage: text.slice(0, 320) };
  const last = words[first + terms.length - 1];
  const cueIndex = videoCues.findLastIndex((cue) => cue.offset <= words[first].index);
  const cue = videoCues[cueIndex];
  if (!cue) return match;
  const end = videoCues[cueIndex + 1]?.offset ?? text.length;
  return {
    ...match,
    matchedVideo: { ...match.matchedVideo, startMs: cue.startMs },
    matchedPassage: text.slice(cue.offset, Math.max(end, last.index + last[0].length)).trim(),
  };
}
