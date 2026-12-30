import { AiCapability } from "@mentingo/luma-sdk";
import { Injectable } from "@nestjs/common";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { PromptService } from "src/ai/services/prompt.service";

import { translateCaptions } from "./caption-translation.utils";

import type { TranscriptTrack } from "./transcript.schema";

@Injectable()
export class CaptionTranslationService {
  constructor(
    private readonly promptService: PromptService,
    private readonly aiRuntimeService: AiRuntimeService,
  ) {}

  isConfigured() {
    return this.aiRuntimeService.isConfiguredFor(AiCapability.TranslationGeneration);
  }

  async translate(track: TranscriptTrack) {
    if (!(await this.isConfigured())) throw new Error("Caption translation disabled");
    // Resolve once per recording. Caption text stays in the model input, outside prompt variables.
    const system = await this.promptService.loadPrompt("videoCaptionTranslationPrompt", {});
    return translateCaptions(track, (texts) =>
      this.aiRuntimeService.translateVideoCaptions(system, texts),
    );
  }
}
