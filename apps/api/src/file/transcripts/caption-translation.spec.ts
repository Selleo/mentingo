import { Test } from "@nestjs/testing";
import { promptTemplates } from "@repo/prompts";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { PromptService } from "src/ai/services/prompt.service";
import { EnvService } from "src/env/services/env.service";

import { CaptionTranslationService } from "./caption-translation.service";
import { translateCaptions } from "./caption-translation.utils";

import type { TranscriptTrack } from "./transcript.schema";

describe("caption localization", () => {
  const track: TranscriptTrack = {
    source: "ai",
    language: "english",
    segments: [
      { startMs: 100, endMs: 2000, text: "Cześć." },
      { startMs: 2000, endMs: 4600, text: "Ready? Tak!" },
    ],
  };
  it("preserves originals and timing across code switching", async () => {
    const [polish, english] = await translateCaptions(track, async () => [
      { id: 0, pl: null, en: "Hello." },
      { id: 1, pl: "Gotowi? Tak!", en: "Ready? Yes!" },
    ]);
    expect(polish.segments[0]).toEqual(track.segments[0]);
    expect(polish.segments[1]).toEqual({ ...track.segments[1], text: "Gotowi? Tak!" });
    expect(english.segments[1]).toEqual({ ...track.segments[1], text: "Ready? Yes!" });
    expect(track.segments[1].text).toBe("Ready? Tak!");
  });
  it("omits a duplicate source track", async () => {
    const translations = await translateCaptions(
      { ...track, language: "pl", segments: track.segments.slice(0, 1) },
      async () => [{ id: 0, pl: null, en: "Hello." }],
    );
    expect(translations.map((item) => item.language)).toEqual(["en"]);
  });
  it("rejects reordered or missing captions", async () => {
    await expect(
      translateCaptions(track, async () => [
        { id: 1, en: null, pl: "Hej" },
        { id: 0, en: "Hi", pl: null },
      ]),
    ).rejects.toThrow("Invalid caption");
    await expect(translateCaptions(track, async () => [])).rejects.toThrow("Invalid caption");
  });
  async function fixture(enabled = true) {
    const get = jest.fn();
    const translateVideoCaptions = jest.fn(async (_system: string, texts: string[]) =>
      texts.map((_text, id) => ({ id, pl: null, en: "Translated" })),
    );
    const module = await Test.createTestingModule({
      providers: [
        CaptionTranslationService,
        PromptService,
        {
          provide: AiRuntimeService,
          useValue: { translateVideoCaptions, isConfiguredFor: async () => enabled },
        },
        { provide: EnvService, useValue: { getAIConfigured: async () => ({ enabled }) } },
      ],
    })
      .useMocker(() => ({}))
      .compile();
    await module.init();
    Object.assign(module.get(PromptService), { langfuseClient: { prompt: { get } } });
    return { get, service: module.get(CaptionTranslationService), translateVideoCaptions };
  }

  it("resolves one managed prompt without dialogue for all batches of a recording", async () => {
    const { get, service, translateVideoCaptions } = await fixture();
    const compile = jest.fn().mockReturnValue("Managed instructions");
    get.mockResolvedValue({ prompt: "managed", compile });
    const segments = Array.from({ length: 49 }, (_, index) => ({
      text: "Private line " + index,
      startMs: index * 1000,
      endMs: (index + 1) * 1000,
    }));
    const translated = await service.translate({ ...track, segments });
    expect(get.mock.calls).toEqual([["videoCaptionTranslationPrompt", { type: "text" }]]);
    expect(compile.mock.calls).toEqual([[{}]]);
    expect(translateVideoCaptions.mock.calls).toEqual([
      ["Managed instructions", segments.slice(0, 48).map((segment) => segment.text)],
      ["Managed instructions", ["Private line 48"]],
    ]);
    expect(translated[0].segments).toHaveLength(49);
  });

  it("uses the bundled prompt when Langfuse cannot provide it", async () => {
    const { get, service, translateVideoCaptions } = await fixture();
    get.mockRejectedValue(new Error("offline"));
    await service.translate(track);
    expect(translateVideoCaptions).toHaveBeenCalledWith(
      promptTemplates.videoCaptionTranslationPrompt.template,
      track.segments.map((segment) => segment.text),
    );
  });

  it("skips template and model requests without a translation provider", async () => {
    const { get, service, translateVideoCaptions } = await fixture(false);
    await expect(service.translate(track)).rejects.toThrow("disabled");
    expect(get).not.toHaveBeenCalled();
    expect(translateVideoCaptions).not.toHaveBeenCalled();
  });
});
