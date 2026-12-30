import { SUPPORTED_LANGUAGES } from "@repo/shared";

import type { TranscriptTrack } from "./transcript.schema";
import type { TranslatedCue } from "src/ai/utils/video-caption-translation.schema";

const targets = [SUPPORTED_LANGUAGES.PL, SUPPORTED_LANGUAGES.EN] as const;

export async function translateCaptions(
  track: TranscriptTrack,
  translate: (texts: string[]) => Promise<TranslatedCue[]>,
) {
  const translated: TranslatedCue[] = [];
  for (let offset = 0; offset < track.segments.length; ) {
    const texts: string[] = [];
    let length = 0;
    while (offset < track.segments.length && texts.length < 48 && length < 5000) {
      const { text } = track.segments[offset++];
      texts.push(text);
      length += text.length;
    }
    const rows = await translate(texts);
    if (
      !Array.isArray(rows) ||
      rows.length !== texts.length ||
      rows.some(
        (row, index) =>
          row?.id !== index ||
          targets.some((target) => {
            const value = row[target];
            return (
              value !== null && (typeof value !== "string" || !value.trim() || value.length > 1000)
            );
          }),
      )
    )
      throw new Error("Invalid caption translations");
    translated.push(...rows);
  }
  const translations: TranscriptTrack[] = [];
  for (const language of targets) {
    const segments = track.segments.map((segment, index) => ({
      ...segment,
      text: translated[index][language]?.trim() ?? segment.text,
    }));
    if (segments.some((segment, index) => segment.text !== track.segments[index].text))
      translations.push({ source: "ai", language, segments });
  }
  return translations;
}
