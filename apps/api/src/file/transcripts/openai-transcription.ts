import { OPENAI_MODELS } from "src/ai/utils/ai.type";

// Only this OpenAI model currently supports native segment timing for the caption track.
export async function transcribePart(audio: Buffer, apiKey: string | undefined): Promise<unknown> {
  if (!apiKey?.trim()) throw new Error("OpenAI transcription is not configured");

  const body = new FormData();
  body.append("model", OPENAI_MODELS.TRANSCRIBE);
  body.append("response_format", "verbose_json");
  body.append("timestamp_granularities[]", "segment");
  body.append("file", new Blob([new Uint8Array(audio)], { type: "audio/mpeg" }), "audio.mp3");

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    redirect: "error",
    body,
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error(`OpenAI transcription failed (HTTP ${response.status})`);
  return response.json();
}
