import { prepareTranslationImages } from "src/ai/utils/translation-images";
import {
  alignTranslationItems,
  commonTranslationContext,
  formatTranslationItem,
  getTranslationContext,
  restoreTranslationStructure,
} from "src/ai/utils/translation-output";

describe("translation output", () => {
  it("restores input order from item IDs", () => {
    const translations = [
      formatTranslationItem("translation-item-2", "Second"),
      formatTranslationItem("translation-item-1", "First"),
    ];

    expect(
      alignTranslationItems(translations, ["translation-item-1", "translation-item-2"]),
    ).toEqual(["First", "Second"]);
  });

  it("rejects a missing item even when another chunk could balance the aggregate count", () => {
    const translations = [
      formatTranslationItem("translation-item-1", "First"),
      formatTranslationItem("translation-item-2", "Second"),
      formatTranslationItem("translation-item-3", "Third"),
    ];

    expect(() =>
      alignTranslationItems(translations, [
        "translation-item-1",
        "translation-item-2",
        "translation-item-3",
        "translation-item-4",
      ]),
    ).toThrow("Translation output item count mismatch");
  });

  it("rejects duplicate and unknown item IDs", () => {
    expect(() =>
      alignTranslationItems(
        [
          formatTranslationItem("translation-item-1", "First"),
          formatTranslationItem("translation-item-1", "Duplicate"),
        ],
        ["translation-item-1", "translation-item-2"],
      ),
    ).toThrow("duplicate item ID");

    expect(() =>
      alignTranslationItems(
        [formatTranslationItem("translation-item-3", "Unknown")],
        ["translation-item-1"],
      ),
    ).toThrow("unknown item ID");
  });

  it("removes the active title and its description from title context", () => {
    expect(
      getTranslationContext("title", 'Webinar "Co to jest AML?"', {
        courseTitle: "Przewodnik po AML",
        chapterTitle: "Materiały video",
        lessonTitle: 'Webinar "Co to jest AML?"',
        lessonDescription: "<p>Odcinek wprowadzający</p>",
      }),
    ).toEqual({
      courseTitle: "Przewodnik po AML",
      chapterTitle: "Materiały video",
    });
  });

  it("keeps the title but removes the duplicated source from description context", () => {
    expect(
      getTranslationContext("description", "<p>Odcinek wprowadzający</p>", {
        lessonTitle: 'Webinar "Co to jest AML?"',
        lessonDescription: "<p>Odcinek wprowadzający</p>",
      }),
    ).toEqual({ lessonTitle: 'Webinar "Co to jest AML?"' });
  });

  it("only lifts context shared by every item and keeps question-specific values local", () => {
    expect(
      commonTranslationContext([
        {
          courseTitle: "Equipment safety",
          chapterTitle: "Approval",
          questionTitle: "Who approves?",
        },
        {
          courseTitle: "Equipment safety",
          chapterTitle: "Approval",
          questionTitle: "When to stop?",
        },
        { courseTitle: "Equipment safety", questionTitle: "When to stop?" },
      ]),
    ).toEqual({ courseTitle: "Equipment safety" });
    expect(commonTranslationContext([{ courseTitle: "Equipment safety" }])).toEqual({});
  });

  it("rejects HTML contamination in titles and changed HTML structure in rich text", () => {
    expect(() =>
      restoreTranslationStructure(
        'Webinar "Co to jest AML?"',
        "Webinář „Co to je AML?“ — <p>Úvodní díl</p>",
      ),
    ).toThrow("unexpectedly contains HTML");

    expect(() =>
      restoreTranslationStructure(
        '<p>Odcinek</p><div data-provider="self"></div>',
        '<p>Díl</p><div data-provider="self"></div',
      ),
    ).toThrow("preserve the source HTML structure");
  });

  it.each([
    '<p data-authoring-block-id="two">Text</p>',
    '<p data-authoring-block-id="one" data-block-index="30">Text</p>',
    '<p data-authoring-block-id="one" onclick="run()">Text</p>',
    '<p data-authoring-block-id="one">Text',
  ])("rejects protected markup changes in %s", (translated) => {
    expect(() =>
      restoreTranslationStructure(
        '<p data-authoring-block-id="one" data-block-index="29">Tekst</p>',
        translated,
      ),
    ).toThrow("preserve the source HTML structure");
  });

  it("keeps image descriptions paired and escapes attribute content without touching decorative images", () => {
    const source = '<img alt="first" src="/1"><img alt="" src="/2"><img alt="third" src="/3">';
    const plan = prepareTranslationImages(source);
    expect(plan.labels).toHaveLength(2);
    const translations = plan.labels.map((label) =>
      label === "first" ? 'one" onload="bad' : "three",
    );
    expect(plan.restore(plan.masked, translations)).toBe(
      '<img alt="one&quot; onload=&quot;bad" src="/1"><img alt="" src="/2"><img alt="three" src="/3">',
    );
    expect(() => plan.restore(plan.masked, ["", ""])).toThrow("Missing image description");
    expect(() =>
      restoreTranslationStructure(
        plan.masked,
        plan.masked.replace('data-translation-image="0"', 'src="/other"'),
      ),
    ).toThrow();
  });
});
