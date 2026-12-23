import { AiCapability, AiCapabilityMode, AiCapabilityProvider } from "@mentingo/luma-sdk";
import { AI_MENTOR_TYPE } from "@repo/shared";

import { AI_RUNTIME_SOURCES } from "src/ai/ai-runtime.types";
import { AiRuntimeService } from "src/ai/services/ai-runtime.service";

import type { AiJudgeModelResult } from "src/ai/judge-configuration/judge-configuration.types";
import type { EnvService } from "src/env/services/env.service";

describe("AiRuntimeService", () => {
  const judgeInput = {
    messages: [
      { role: "system" as const, content: "Judge using C1 and B1." },
      { role: "user" as const, content: "Learner response" },
    ],
  };
  const authoringInput = {
    messages: [
      { role: "system" as const, content: "Author the rubric." },
      { role: "user" as const, content: "Assess discovery skills." },
    ],
    temperature: 0,
  };
  const generatedConfiguration = {
    taskGoal: "The learner uncovers the customer's needs.",
    passingThresholdPercent: 70,
    criteria: [
      {
        ref: "C1",
        title: "Discovers needs",
        expectedBehavior: "Asks questions about the customer's situation.",
        maxScore: 1,
        scoreGuidance: [
          { score: 0, description: "Does not ask a discovery question.", example: null },
          {
            score: 1,
            description: "Asks a relevant discovery question.",
            example: "What are you trying to improve?",
          },
        ],
      },
    ],
    blockingErrors: [],
  };
  const generatedMentorConfiguration = {
    scenario: "A customer challenges a delayed delivery.",
    aiRole: "Marek, the customer",
    learnerRole: "Customer support specialist",
    characterGoal: "Obtain a credible resolution date.",
    difficulty: "realistic" as const,
    factsAndConstraints: null,
    openingInstruction: null,
    additionalInstructions: null,
  };

  it("uses the Core Judge fallback with the structured result contract", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const coreResult: AiJudgeModelResult = {
      criterionResults: [
        {
          criterionRef: "C1",
          awardedScore: 3,
          learnerSafeFeedback: "The learner addressed the configured behavior.",
        },
      ],
      triggeredBlockingErrors: [
        {
          blockingErrorRef: "B1",
          learnerSafeFeedback: "The learner made an unsupported promise.",
        },
      ],
    };
    const judgeCore = jest.fn().mockResolvedValue(coreResult);
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.CORE);

    const result = await service.judgeMentor(judgeInput, judgeCore);

    expect(service.resolveSource).toHaveBeenCalledWith(AiCapability.AiMentorJudge);
    expect(judgeCore).toHaveBeenCalledTimes(1);
    expect(result).toEqual(coreResult);
  });

  it("resolves the Judge source from the configured AI Mentor Judge capability", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const getLumaConfiguration = jest.fn().mockResolvedValue({
      capabilities: {
        [AiCapability.AiMentorJudge]: {
          enabled: true,
          mode: AiCapabilityMode.Custom,
          provider: AiCapabilityProvider.Luma,
        },
      },
    });
    Object.defineProperty(service, "getLumaConfiguration", {
      configurable: true,
      value: getLumaConfiguration,
    });

    await expect(service.resolveSource(AiCapability.AiMentorJudge)).resolves.toBe(
      AI_RUNTIME_SOURCES.LUMA,
    );
    expect(getLumaConfiguration).toHaveBeenCalledTimes(1);
  });

  it("uses the configured Luma Judge when it returns structured evidence", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const lumaResult: AiJudgeModelResult = {
      criterionResults: [
        {
          criterionRef: "C1",
          awardedScore: 2,
          learnerSafeFeedback: "The learner partially demonstrated the behavior.",
        },
      ],
      triggeredBlockingErrors: [],
    };
    const judgeCore = jest.fn<Promise<AiJudgeModelResult>, []>();
    const judgeLuma = jest.fn().mockResolvedValue(lumaResult);
    const getLumaClient = jest.fn().mockResolvedValue({ mentor: { judge: judgeLuma } });
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: getLumaClient,
    });

    const result = await service.judgeMentor(judgeInput, judgeCore);

    expect(judgeLuma).toHaveBeenCalledWith(judgeInput);
    expect(judgeCore).not.toHaveBeenCalled();
    expect(result).toEqual(lumaResult);
  });

  it("passes the abort signal to a Luma mentor stream", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const abortController = new AbortController();
    const input = {
      messages: [{ role: "user" as const, content: "Continue" }],
      temperature: 0.2,
    };
    const streamChat = jest.fn().mockResolvedValue({
      data: (async function* () {
        yield Buffer.from("response");
      })(),
    });
    const createCoreStream = jest.fn();
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({ mentor: { streamChat } }),
    });

    const result = await service.streamMentorChat(input, createCoreStream, abortController.signal);

    expect(streamChat).toHaveBeenCalledWith(input, { signal: abortController.signal });
    expect(createCoreStream).not.toHaveBeenCalled();
    expect(result.source).toBe(AI_RUNTIME_SOURCES.LUMA);
  });

  it("preserves reserved markers and Unicode at every HTTP byte split", async () => {
    const raw = "⟦say:zero przecinek cztery siedem⟧0,47⟦/say⟧ złoty 🧑🏽‍💻";
    const bytes = Buffer.from(raw, "utf8");
    const service = new AiRuntimeService({} as EnvService);
    for (let split = 0; split <= bytes.length; split += 1) {
      const chunks = (async function* () {
        yield bytes.subarray(0, split);
        yield bytes.subarray(split);
      })();
      let decoded = "";
      for await (const text of service["readLumaTextStream"](chunks)) decoded += text;
      expect(decoded).toBe(raw);
    }
    const chunks = (async function* () {
      for (let index = 0; index < bytes.length; index += 1) yield bytes.subarray(index, index + 1);
    })();
    let decoded = "";
    for await (const text of service["readLumaTextStream"](chunks)) decoded += text;
    expect(decoded).toBe(raw);
  });

  it("flushes an incomplete final UTF-8 sequence without dropping preceding text", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const chunks = (async function* () {
      yield Buffer.from([0x41, 0xe2]);
    })();
    let decoded = "";
    for await (const text of service["readLumaTextStream"](chunks)) decoded += text;
    expect(decoded).toBe("A\uFFFD");
  });

  it("does not fall back to Core when an interrupted Luma stream is aborted", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const abortController = new AbortController();
    abortController.abort("MENTOR_RESPONSE_INTERRUPTED");
    const cancellation = new Error("canceled");
    const streamChat = jest.fn().mockRejectedValue(cancellation);
    const createCoreStream = jest.fn();
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({ mentor: { streamChat } }),
    });

    await expect(
      service.streamMentorChat(
        {
          messages: [{ role: "user", content: "Continue" }],
          temperature: 0.2,
        },
        createCoreStream,
        abortController.signal,
      ),
    ).rejects.toBe(cancellation);
    expect(createCoreStream).not.toHaveBeenCalled();
  });

  it("falls back to Core when Luma returns the legacy Judge shape", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const coreResult: AiJudgeModelResult = {
      criterionResults: [],
      triggeredBlockingErrors: [],
    };
    const judgeCore = jest.fn().mockResolvedValue(coreResult);
    const judgeLuma = jest.fn().mockResolvedValue({
      summary: "Legacy response",
      passed: true,
      minScore: 0,
      score: 0,
      maxScore: 0,
      percentage: 100,
    });
    const getLumaClient = jest.fn().mockResolvedValue({ mentor: { judge: judgeLuma } });
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: getLumaClient,
    });

    const result = await service.judgeMentor(judgeInput, judgeCore);

    expect(judgeLuma).toHaveBeenCalledWith(judgeInput);
    expect(getLumaClient).toHaveBeenCalledTimes(1);
    expect(judgeCore).toHaveBeenCalledTimes(1);
    expect(result).toEqual(coreResult);
  });

  it("uses Luma for AI Judge configuration generation", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const generateCore = jest.fn();
    const generateJudgeConfiguration = jest.fn().mockResolvedValue(generatedConfiguration);
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({ ai: { generateJudgeConfiguration } }),
    });

    const result = await service.generateJudgeConfiguration(authoringInput, generateCore);

    expect(service.resolveSource).toHaveBeenCalledWith(AiCapability.AiJudgeConfigurationGenerator);
    expect(generateJudgeConfiguration).toHaveBeenCalledWith(authoringInput);
    expect(generateCore).not.toHaveBeenCalled();
    expect(result).toEqual(generatedConfiguration);
  });

  it("uses Luma for AI Mentor configuration generation", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const generateCore = jest.fn();
    const generateMentorConfiguration = jest.fn().mockResolvedValue(generatedMentorConfiguration);
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({ ai: { generateMentorConfiguration } }),
    });
    const input = { ...authoringInput, configurationType: AI_MENTOR_TYPE.ROLEPLAY };

    const result = await service.generateMentorConfiguration(input, generateCore);

    expect(service.resolveSource).toHaveBeenCalledWith(AiCapability.AiMentorConfigurationGenerator);
    expect(generateMentorConfiguration).toHaveBeenCalledWith(input);
    expect(generateCore).not.toHaveBeenCalled();
    expect(result).toEqual(generatedMentorConfiguration);
  });

  it("falls back to Core when Luma AI Mentor configuration generation is invalid", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const generateCore = jest.fn().mockResolvedValue(generatedMentorConfiguration);
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({
        ai: { generateMentorConfiguration: jest.fn().mockResolvedValue({ scenario: "partial" }) },
      }),
    });

    await expect(
      service.generateMentorConfiguration(
        { ...authoringInput, configurationType: AI_MENTOR_TYPE.ROLEPLAY },
        generateCore,
      ),
    ).resolves.toEqual(generatedMentorConfiguration);
    expect(generateCore).toHaveBeenCalledTimes(1);
  });

  it("falls back to Core when Luma AI Judge configuration generation fails", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const coreConfiguration = { ...generatedConfiguration, passingThresholdPercent: 80 };
    const generateCore = jest.fn().mockResolvedValue(coreConfiguration);
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({
        ai: { generateJudgeConfiguration: jest.fn().mockRejectedValue(new Error("offline")) },
      }),
    });

    await expect(service.generateJudgeConfiguration(authoringInput, generateCore)).resolves.toEqual(
      coreConfiguration,
    );
    expect(generateCore).toHaveBeenCalledTimes(1);
  });

  describe("video caption routing", () => {
    function fixture(translations: string[]) {
      const service = new AiRuntimeService({
        getAIConfigured: async () => ({ enabled: false }),
      } as EnvService);
      const generateTranslations = jest.fn().mockResolvedValue({ translations });
      jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
      jest.spyOn(service, "getAISdkOpenAI").mockRejectedValue(new Error("Core fallback"));
      Object.defineProperty(service, "getLumaClient", {
        value: jest.fn().mockResolvedValue({ ai: { generateTranslations } }),
      });
      return { service, generateTranslations };
    }

    it("uses Luma without a Core key and preserves unchanged languages", async () => {
      const { service, generateTranslations } = fixture([
        "0:pl",
        "0:en\nHello",
        "1:pl\nTak",
        "1:en",
      ]);
      await expect(service.isConfiguredFor(AiCapability.TranslationGeneration)).resolves.toBe(true);
      await expect(service.translateVideoCaptions("Translate", ["Cześć", "Yes"])).resolves.toEqual([
        { id: 0, pl: null, en: "Hello" },
        { id: 1, pl: "Tak", en: null },
      ]);
      expect(service.resolveSource).toHaveBeenLastCalledWith(AiCapability.TranslationGeneration);
      expect(generateTranslations).toHaveBeenCalledTimes(1);
      expect(service.getAISdkOpenAI).not.toHaveBeenCalled();
    });

    it.each([["0:pl"], ["0:en", "0:pl"], ["1:pl", "1:en"]])(
      "falls back for mismatched cue tags %s",
      async (...tags) => {
        const { service } = fixture(tags);
        await expect(service.translateVideoCaptions("Translate", ["Yes"])).rejects.toThrow(
          "Core fallback",
        );
        expect(service.getAISdkOpenAI).toHaveBeenCalledTimes(1);
      },
    );
  });

  it("falls back to Core when Luma translation generation returns an invalid result", async () => {
    const service = new AiRuntimeService({} as EnvService);

    const input = {
      messages: [{ role: "user" as const, content: "Translate this" }],
      temperature: 0,
    };
    const coreResult = { translations: ["translation-item-1\nTłumaczenie"] };
    const generateCore = jest.fn().mockResolvedValue(coreResult);
    const generateTranslations = jest.fn().mockResolvedValue({ translations: [null] });

    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({ ai: { generateTranslations } }),
    });

    await expect(service.generateTranslations(input, generateCore)).resolves.toEqual(coreResult);
    expect(generateTranslations).toHaveBeenCalledWith(input);
    expect(generateCore).toHaveBeenCalledTimes(1);
  });

  it("uses Luma for AI Judge configuration validation", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const validation = { summary: "The rubric is ready.", issues: [] };
    const validateCore = jest.fn();
    const validateJudgeConfiguration = jest.fn().mockResolvedValue(validation);
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({ ai: { validateJudgeConfiguration } }),
    });

    const result = await service.validateJudgeConfiguration(authoringInput, validateCore);

    expect(service.resolveSource).toHaveBeenCalledWith(AiCapability.AiJudgeConfigurationValidator);
    expect(validateJudgeConfiguration).toHaveBeenCalledWith(authoringInput);
    expect(validateCore).not.toHaveBeenCalled();
    expect(result).toEqual(validation);
  });

  it("falls back to Core when Luma AI Judge configuration validation is invalid", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const coreValidation = { summary: "Core validation result.", issues: [] };
    const validateCore = jest.fn().mockResolvedValue(coreValidation);
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({
        ai: {
          validateJudgeConfiguration: jest.fn().mockResolvedValue({ summary: "Missing issues" }),
        },
      }),
    });

    await expect(service.validateJudgeConfiguration(authoringInput, validateCore)).resolves.toEqual(
      coreValidation,
    );
    expect(validateCore).toHaveBeenCalledTimes(1);
  });

  it("uses the shared quality evaluator capability for AI Mentor configuration validation", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const validation = { summary: "The mentor behavior is ready.", issues: [] };
    const validateCore = jest.fn();
    const validateMentorConfiguration = jest.fn().mockResolvedValue(validation);
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({ ai: { validateMentorConfiguration } }),
    });

    const result = await service.validateMentorConfiguration(authoringInput, validateCore);

    expect(service.resolveSource).toHaveBeenCalledWith(AiCapability.AiJudgeConfigurationValidator);
    expect(validateMentorConfiguration).toHaveBeenCalledWith(authoringInput);
    expect(validateCore).not.toHaveBeenCalled();
    expect(result).toEqual(validation);
  });

  it("falls back to Core when Luma AI Mentor configuration validation is invalid", async () => {
    const service = new AiRuntimeService({} as EnvService);
    const coreValidation = { summary: "Core mentor validation result.", issues: [] };
    const validateCore = jest.fn().mockResolvedValue(coreValidation);
    jest.spyOn(service, "resolveSource").mockResolvedValue(AI_RUNTIME_SOURCES.LUMA);
    Object.defineProperty(service, "getLumaClient", {
      configurable: true,
      value: jest.fn().mockResolvedValue({
        ai: {
          validateMentorConfiguration: jest.fn().mockResolvedValue({ summary: "Missing issues" }),
        },
      }),
    });

    await expect(
      service.validateMentorConfiguration(authoringInput, validateCore),
    ).resolves.toEqual(coreValidation);
    expect(validateCore).toHaveBeenCalledTimes(1);
  });
});
