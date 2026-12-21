import { SEMANTIC_SEARCH_MAX_CHUNKS } from "./semantic-search-index.constants";

import type { MatchRow } from "./global-search.types";
import type { VideoCueOffset } from "./semantic-search-index.types";
import type { TranscriptTrack } from "src/file/transcripts/transcript.schema";

export function videoPassages(track: TranscriptTrack) {
  const passages: { cues: VideoCueOffset[]; content: string }[] = [];
  for (const segment of track.segments) {
    const previous = passages.at(-1);
    if (
      !previous ||
      segment.startMs - previous.cues[0].startMs >= 45000 ||
      previous.content.length + segment.text.length >= 2200
    ) {
      passages.push({ cues: [{ startMs: segment.startMs, offset: 0 }], content: segment.text });
    } else {
      previous.cues.push({ startMs: segment.startMs, offset: previous.content.length + 1 });
      previous.content += " " + segment.text;
    }
  }
  if (passages.length > SEMANTIC_SEARCH_MAX_CHUNKS) throw new Error("Too many video passages");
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
