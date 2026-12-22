import { loadAiSdk } from "./ai-esm";
import { OPENAI_MODELS } from "./ai.type";
import { videoCaptionTranslationSchema } from "./video-caption-translation.schema";

import type { OpenAIProvider } from "@ai-sdk/openai";
import type { Static } from "@sinclair/typebox";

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
    prompt: JSON.stringify(texts.map((text, id) => ({ id, text }))),
    output: Output.object({ schema }),
    telemetry: { isEnabled: false },
    providerOptions: { openai: { store: false } },
    abortSignal: AbortSignal.timeout(120000),
    maxRetries: 0,
  });
  return result.output.cues;
}
