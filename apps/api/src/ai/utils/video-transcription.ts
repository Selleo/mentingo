import { loadAiSdk } from "./ai-esm";
import { OPENAI_MODELS } from "./ai.type";

import type { OpenAIProvider, OpenAITranscriptionModelOptions } from "@ai-sdk/openai";

export async function transcribeVideoAudio(provider: OpenAIProvider, audio: Buffer) {
  const { transcribe } = await loadAiSdk();
  const result = await transcribe({
    model: provider.transcription(OPENAI_MODELS.TRANSCRIBE),
    audio,
    providerOptions: {
      openai: { timestampGranularities: ["segment"] } satisfies OpenAITranscriptionModelOptions,
    },
    telemetry: { isEnabled: false },
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(120000),
  });

  // Whisper's verbose segments include no_speech_prob, which the SDK's normalized segments omit.
  const response = result.responses[0];
  const body = response && "body" in response ? response.body : undefined;
  if (body && typeof body === "object" && "segments" in body && Array.isArray(body.segments))
    return body;

  return {
    language: result.language,
    segments: result.segments.map(({ text, startSecond, endSecond }) => ({
      text,
      start: startSecond,
      end: endSecond,
    })),
  };
}
