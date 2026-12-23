import { SUPPORTED_LANGUAGES } from "@repo/shared";

import type { Captions, VideoAsset } from "./captions.types";

export function videoAsset(src?: string | null): VideoAsset | undefined {
  const match = src?.match(/\/api\/(lesson|news|articles)\/\1-resource\/([\da-f-]{36})(?:[?#]|$)/i);
  const scope = match?.[1].toLowerCase();
  if (match && (scope === "lesson" || scope === "articles" || scope === "news"))
    return { scope, id: match[2] };
}
export function timeLabel(milliseconds: number) {
  const value = new Date(milliseconds).toISOString();
  return value.slice(milliseconds >= 3600000 ? 11 : 14, 19);
}
export function languageCode(language: string) {
  const english = new Intl.DisplayNames(["en"], { type: "language" });
  return (
    Object.values(SUPPORTED_LANGUAGES).find(
      (code) => english.of(code)?.toLowerCase() === language.toLowerCase(),
    ) ?? (/^[a-z]{2,3}$/i.test(language) ? language.toLowerCase() : "und")
  );
}
export function captionLabel(track: Captions, locale: string) {
  const code = languageCode(track.language);
  const name =
    code === "und"
      ? track.language
      : (new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code);
  return name.charAt(0).toUpperCase() + name.slice(1) + (track.source === "ai" ? " (AI)" : "");
}
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 23);
export function toVtt(track: Captions) {
  return (
    "WEBVTT\n\n" +
    track.segments
      .map((segment) => {
        const text = segment.text
          .replace(/\s+/g, " ")
          .trim()
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;");
        return clock(segment.startMs) + " --> " + clock(segment.endMs) + "\n" + text;
      })
      .join("\n\n") +
    "\n"
  );
}
function milliseconds(time: string) {
  const parsed = time.match(/^(?:(\d{2}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/);
  if (!parsed) throw new Error("Invalid timestamp");
  return (
    (Number(parsed[1] ?? 0) * 3600 + Number(parsed[2]) * 60 + Number(parsed[3])) * 1000 +
    Number(parsed[4])
  );
}
export function parseSubtitles(input: string, language: string): Captions {
  const segments: Captions["segments"] = [];
  const blocks = input
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/\n[ \t]*\n+/);
  for (const block of blocks) {
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(block)) continue;
    const lines = block.split("\n");
    if (!lines[0].includes("-->")) lines.shift();
    const timing = lines
      .shift()
      ?.trim()
      .split(/\s+-->\s+/);
    if (!timing || timing.length !== 2) throw new Error("Invalid cue");
    const startMs = milliseconds(timing[0]);
    const endMs = milliseconds(timing[1].split(/\s/)[0]);
    const text = lines
      .join(" ")
      .replace(/<[^>]*>/g, "")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&")
      .trim();
    if (
      !text ||
      text.length > 1000 ||
      startMs < (segments.at(-1)?.endMs ?? 0) ||
      endMs <= startMs ||
      endMs >= 86400000
    )
      throw new Error("Invalid cue");
    segments.push({ startMs, endMs, text });
  }
  if (!segments.length) throw new Error("Empty subtitles");
  return { segments, language, source: "manual" };
}

// A mixed recording has no single source language. Use a distinct key so it never
// competes with the fully localized track for the same language.
export function captionChoices(
  original: Captions,
  translations: Captions[] | undefined,
  locale: string,
  originalLabel: string,
) {
  const mixed = translations?.length === 2;
  const sourceCode = mixed ? "mul" : languageCode(original.language);
  return [
    {
      key: "original",
      code: sourceCode,
      track: original,
      label: mixed ? originalLabel : captionLabel(original, locale),
    },
    ...(translations ?? []).map((track) => ({
      key: track.language,
      code: track.language,
      track,
      label: captionLabel(track, locale),
    })),
  ];
}
