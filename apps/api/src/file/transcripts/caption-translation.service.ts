import { Injectable } from "@nestjs/common";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { PromptService } from "src/ai/services/prompt.service";
import { EnvService } from "src/env/services/env.service";

import { translateCaptions } from "./caption-translation.utils";

import type { TranscriptTrack } from "./transcript.schema";

@Injectable()
export class CaptionTranslationService {
  constructor(
    private readonly promptService: PromptService,
    private readonly aiRuntimeService: AiRuntimeService,
    private readonly envService: EnvService,
  ) {}

  async translate(track: TranscriptTrack) {
    if (!(await this.envService.getAIConfigured()).enabled)
      throw new Error("Caption translation disabled");
    // Resolve once per recording. Caption text stays in the model input, outside prompt variables.
    const system = await this.promptService.loadPrompt("videoCaptionTranslationPrompt", {});
    return translateCaptions(track, (texts) =>
      this.aiRuntimeService.translateVideoCaptions(system, texts),
    );
  }
}
