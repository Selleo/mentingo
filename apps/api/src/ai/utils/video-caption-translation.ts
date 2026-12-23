import { loadAiSdk } from "./ai-esm";
import { OPENAI_MODELS } from "./ai.type";
import { videoCaptionTranslationSchema } from "./video-caption-translation.schema";

import type { TranslatedCue } from "./video-caption-translation.schema";
import type { OpenAIProvider } from "@ai-sdk/openai";
import type { GenerateTranslationsOptions } from "@mentingo/luma-sdk";
import type { Static } from "@sinclair/typebox";

function captionDialogue(texts: string[]) {
  return JSON.stringify(texts.map((text, id) => ({ id, text })));
}

// Luma's translation contract is a flat list of strings. Keep cue identity explicit.
export function captionTranslationInput(
  system: string,
  texts: string[],
): GenerateTranslationsOptions {
  return {
    messages: [
      { role: "system", content: system },
      {
        role: "user",
        content: [
          "Return two strings per cue in translations, in input order. For each id use id:pl followed by a newline and Polish text, then id:en followed by a newline and English text. For null return only the id and language tag, e.g. 0:pl.",
          captionDialogue(texts),
        ].join("\n"),
      },
    ],
    temperature: 0,
  };
}

export function parseCaptionTranslations(translations: string[], count: number): TranslatedCue[] {
  if (translations.length !== count * 2) throw new Error("Unexpected caption count");
  function read(value: string, tag: string) {
    if (value === tag) return null;
    const text = value.slice(tag.length + 1).trim();
    if (!value.startsWith(tag + "\n") || !text || text.length > 1000)
      throw new Error("Invalid caption translation");
    return text;
  }
  return Array.from({ length: count }, (_, id) => ({
    id,
    pl: read(translations[id * 2], id + ":pl"),
    en: read(translations[id * 2 + 1], id + ":en"),
  }));
}

export async function generateVideoCaptionTranslations(
  provider: OpenAIProvider,
  system: string,
  texts: string[],
) {
  const { generateText, jsonSchema, Output } = await loadAiSdk();
  const schema = jsonSchema<Static<typeof videoCaptionTranslationSchema>>(
    videoCaptionTranslationSchema,
  );
  const result = await generateText({
    model: provider(OPENAI_MODELS.TRANSLATION),
    system,
    prompt: captionDialogue(texts),
    output: Output.object({ schema }),
    telemetry: { isEnabled: false },
    providerOptions: { openai: { store: false } },
    abortSignal: AbortSignal.timeout(120000),
    maxRetries: 0,
  });
  return result.output.cues;
}
