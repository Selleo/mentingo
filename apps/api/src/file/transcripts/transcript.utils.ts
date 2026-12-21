import type { TranscriptTrack } from "./transcript.schema";
import type { TranscriptJob, VideoResource } from "./transcript.types";

export const transcriptKey = ({ tenantId, resourceId, revision }: TranscriptJob) =>
  `video-transcripts/${tenantId}/${resourceId}/${revision}.json`;

export function currentTranscript(resource: VideoResource) {
  const state = resource.videoTranscript;
  if (!state || state.reference !== resource.reference) return;
  if (state.status === "processing" && Date.now() - state.startedAt > 3600000)
    return { ...state, status: "failed" as const };
  if (
    state.translation?.status === "processing" &&
    Date.now() - state.translation.startedAt > 3600000
  )
    return { ...state, translation: { ...state.translation, status: "failed" as const } };
  return state;
}
export function validTrack(track: TranscriptTrack, duration?: number) {
  let lastEnd = 0;
  return (
    !!track.language.trim() &&
    track.segments.length > 0 &&
    track.segments.length <= 20000 &&
    track.segments.every(({ startMs, endMs, text }) => {
      const valid =
        startMs >= lastEnd &&
        endMs < 86400000 &&
        endMs > startMs &&
        (!duration || endMs <= duration * 1000 + 1000) &&
        !!text.trim() &&
        text.length <= 1000;
      lastEnd = endMs;
      return valid;
    })
  );
}
export function transcriptionEnabled(tenantId: string) {
  return Boolean(
    process.env.OPENAI_API_KEY?.trim() &&
      process.env.VIDEO_TRANSCRIPT_TENANTS?.split(",")
        .map((value) => value.trim())
        .includes(tenantId),
  );
}

export const PART_SECONDS = 1800;
export function parseSpeech(input: unknown, offset: number, durationMs = Infinity) {
  const result: TranscriptTrack = { language: "und", source: "ai", segments: [] };
  if (
    !input ||
    typeof input !== "object" ||
    !("segments" in input) ||
    !Array.isArray(input.segments)
  )
    throw new Error("Invalid speech response");
  if ("language" in input && typeof input.language === "string")
    result.language = input.language.trim().slice(0, 50) || "und";
  let previous = 0;
  for (const item of input.segments) {
    if (
      typeof item?.text !== "string" ||
      !Number.isFinite(item.start) ||
      !Number.isFinite(item.end) ||
      item.no_speech_prob >= 0.8
    )
      continue;
    const text = item.text.trim();
    const startMs = Math.max(previous, Math.round(item.start * 1000));
    const endMs = Math.min(durationMs - offset, PART_SECONDS * 1000, Math.round(item.end * 1000));
    if (!text || endMs <= startMs) continue;
    result.segments.push({ text, startMs: startMs + offset, endMs: endMs + offset });
    previous = endMs;
  }
  return result;
}

export function translationKey(job: TranscriptJob) {
  if (!job.translationId) throw new Error("Missing translation id");
  return transcriptKey(job).replace(/\.json$/, "." + job.translationId + ".translations.json");
}
