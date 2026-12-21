import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { OPENAI_MODELS } from "src/ai/utils/ai.type";
import { translateCaptions } from "src/file/transcripts/caption-translation";
import { transcribePart } from "src/file/transcripts/openai-transcription";
import { parseSpeech, validTrack } from "src/file/transcripts/transcript.utils";

import catalogue from "./video-caption-cases.v1.json";

import type { TranscriptTrack } from "src/file/transcripts/transcript.schema";

type Scenario = (typeof catalogue.cases)[number];

export function sourceTrack(item: Scenario): TranscriptTrack {
  return {
    language: item.language,
    source: "ai",
    segments: item.texts.map((text, index) => ({
      text,
      startMs: 200 + index * 4000,
      endMs: 3700 + index * 4000,
    })),
  };
}

export function checkCaptions(item: Scenario, tracks: TranscriptTrack[]) {
  const errors: string[] = [];
  const expected = Object.entries(item.expected);
  const original = sourceTrack(item);
  if (tracks.length !== expected.length) errors.push("track count");
  for (const [language, patterns] of expected) {
    const track = tracks.find((candidate) => candidate.language === language);
    if (!track || !validTrack(track) || track.segments.length !== original.segments.length) {
      errors.push(language + " coverage");
      continue;
    }
    original.segments.forEach(({ startMs, endMs, text }, index) => {
      const actual = track.segments[index];
      const pattern = patterns?.[index];
      if (actual.startMs !== startMs || actual.endMs !== endMs)
        errors.push(language + " timing " + index);
      if (
        !pattern ||
        !(pattern === "=" ? actual.text === text : new RegExp(pattern, "iu").test(actual.text))
      )
        errors.push(language + " content " + index);
    });
  }
  return errors;
}

export function checkSpeech(text: string, track: TranscriptTrack) {
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.join(" ");
  const actual = track.segments.map((segment) => segment.text).join(" ");
  return validTrack(track) && normalize(text) === normalize(actual) ? [] : ["speech mismatch"];
}

export async function runCaptionCases(ids: string[], path: string) {
  const selected = catalogue.cases.filter(({ id }) => ids.includes(id));
  const speech = catalogue.speech.filter(({ id }) => ids.includes(id));
  if (
    !ids.length ||
    selected.length + speech.length !== ids.length ||
    !process.env.OPENAI_API_KEY?.trim()
  )
    throw new Error("Check case selection and OpenAI configuration");
  const tenant = "synthetic-caption-evaluation";
  const previous = process.env.VIDEO_TRANSCRIPT_TENANTS;
  const results = [];
  try {
    process.env.VIDEO_TRANSCRIPT_TENANTS = tenant;
    for (const item of speech) {
      const dir = mkdtempSync(join(tmpdir(), "caption-eval-"));
      let audio: Buffer;
      try {
        const input = join(dir, "speech.aiff");
        execFileSync("say", ["-v", item.voice, "-o", input, item.text]);
        audio = execFileSync("ffmpeg", [
          "-v",
          "error",
          "-i",
          input,
          "-ar",
          "16000",
          "-ac",
          "1",
          "-f",
          "mp3",
          "pipe:1",
        ]);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
      const track = parseSpeech(await transcribePart(audio), 0);
      results.push({
        id: item.id,
        model: OPENAI_MODELS.TRANSCRIBE,
        original: item.text,
        track,
        errors: checkSpeech(item.text, track),
      });
    }
    for (const item of selected) {
      const tracks = await translateCaptions(sourceTrack(item), tenant);
      results.push({
        id: item.id,
        model: OPENAI_MODELS.TRANSLATION,
        original: item.texts,
        tracks,
        errors: checkCaptions(item, tracks),
      });
    }
  } finally {
    if (previous === undefined) delete process.env.VIDEO_TRANSCRIPT_TENANTS;
    else process.env.VIDEO_TRANSCRIPT_TENANTS = previous;
  }
  writeFileSync(path, JSON.stringify({ version: catalogue.version, results }, null, 2), {
    mode: 0o600,
    flag: "wx",
  });
  return results.some(({ errors }) => errors.length) ? 1 : 0;
}
