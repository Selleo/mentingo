import { SUPPORTED_LANGUAGES } from "@repo/shared";

import { courses } from "src/storage/schema";

import { AiService } from "./ai.service";

import type { ContextualCourseTranslationType } from "src/courses/types/course.types";

jest.mock("@langfuse/tracing", () => ({
  observe: (work: () => unknown) => work,
  propagateAttributes: (_attributes: unknown, work: () => unknown) => work(),
}));

jest.mock("src/ai/utils/ai-esm", () => ({
  loadAiSdk: async () => ({ jsonSchema: jest.fn() }),
}));

describe("Course translation requests", () => {
  it("shares common context for course copy and retains the full AI instructions prompt", async () => {
    const loadPrompt = jest.fn().mockImplementation(async (name: string) => name);
    const generateTranslations = jest
      .fn()
      .mockResolvedValueOnce({
        translations: ["translation-item-2\nPrzerwa", "translation-item-1\nRejestr"],
      })
      .mockResolvedValueOnce({
        translations: ["translation-item-3\nSprawdź numer", "translation-item-4\nPodaj numer"],
      });
    const service: AiService = Object.assign(Object.create(AiService.prototype), {
      promptService: { loadPrompt },
      aiRuntimeService: { generateTranslations },
    });
    const makeItem = (
      base: string,
      metadata: string,
      questionTitle: string,
      preserveAiBehavior?: true,
    ): ContextualCourseTranslationType => ({
      data: { id: "fixture", base, field: courses.title, idColumn: courses.id },
      metadata,
      context: { courseTitle: "Equipment safety", questionTitle },
      preserveAiBehavior,
    });

    await expect(
      service.generateMissingTranslations(
        [
          makeItem("Log", "option label", "Where do you record the incident?"),
          makeItem("Break", "option label", "When can you leave your station?"),
          makeItem(
            "Check the number",
            "AI Mentor opening instruction",
            "What did you observe?",
            true,
          ),
          makeItem(
            "Provide the number",
            "AI Judge expected behavior",
            "What did you observe?",
            true,
          ),
        ],
        SUPPORTED_LANGUAGES.PL,
        "fixture",
        2,
      ),
    ).resolves.toEqual([
      ["Rejestr", "Przerwa"],
      ["Sprawdź numer", "Podaj numer"],
    ]);

    expect(loadPrompt.mock.calls).toEqual([
      ["courseTranslationCompactPrompt", { language: "pl" }],
      ["translationPrompt", { language: "pl" }],
    ]);
    const [regular, behavior] = generateTranslations.mock.calls.map(([input]) => input.messages);
    expect(regular[0].content).toBe("courseTranslationCompactPrompt");
    expect(regular[1].content).toContain(
      "SHARED CONTEXT FOR EVERY ITEM:\nCourse: Equipment safety",
    );
    expect(regular[1].content.match(/Course: Equipment safety/g)).toHaveLength(1);
    expect(regular[1].content).toContain("Question: Where do you record the incident?");
    expect(regular[1].content).toContain("Question: When can you leave your station?");
    expect(behavior[0].content).toBe("translationPrompt");
    expect(behavior[1].content.match(/Course: Equipment safety/g)).toHaveLength(2);
  });
});
