import { load } from "cheerio";
import { escape } from "lodash";

import { TranslationStructureError } from "./translation-output";

import type { ContextualCourseTranslationType } from "src/courses/types/course.types";

// Keep the original markup byte-for-byte outside localized attributes. Serializing
// a parsed fragment would also normalize unrelated authoring and quiz markup.
export function prepareTranslationImages(source: string) {
  const labels: string[] = [];
  const images = new Map<string, (translations: string[]) => string>();
  let masked = source;
  if (/<(?:img|div)\s/i.test(source)) {
    const document = load(source, { sourceCodeLocationInfo: true }, false);
    const elements = document('img, div[data-node-type="image"]').toArray();
    // Work backwards so replacing a tag leaves all remaining source offsets valid.
    for (const element of elements.reverse()) {
      // Cheerio exposes parse5 attribute offsets at runtime but domhandler types only the tag.
      const tag = element.sourceCodeLocation?.startTag as
        | {
            startOffset: number;
            endOffset: number;
            attrs?: Record<string, { startOffset: number; endOffset: number }>;
          }
        | undefined;
      if (!tag) continue;
      const attributes = ["alt", "data-alt", "title"].flatMap((name) => {
        const value = element.attribs[name];
        const location = tag.attrs?.[name];
        if (!value?.trim() || !location) return [];
        const index = labels.push(value) - 1;
        return [
          {
            name,
            index,
            start: location.startOffset - tag.startOffset,
            end: location.endOffset - tag.startOffset,
          },
        ];
      });
      if (!attributes.length) continue;

      let markerIndex = images.size;
      let marker = `<${element.name} data-translation-image="${markerIndex}">`;
      while (masked.includes(marker)) {
        markerIndex++;
        marker = `<${element.name} data-translation-image="${markerIndex}">`;
      }
      const original = source.slice(tag.startOffset, tag.endOffset);
      attributes.sort((first, second) => second.start - first.start);
      images.set(marker, (translations) => {
        let rendered = original;
        for (const { start, end, name, index } of attributes) {
          const label = translations[index];
          if (!label?.trim()) throw new TranslationStructureError("Missing image description");
          rendered = rendered.slice(0, start) + `${name}="${escape(label)}"` + rendered.slice(end);
        }
        return rendered;
      });
      masked = masked.slice(0, tag.startOffset) + marker + masked.slice(tag.endOffset);
    }
  }

  return {
    masked,
    labels,
    restore(text: string, translations: string[]) {
      if (!images.size) return text;
      return text.replace(
        /<(?:img|div) data-translation-image="\d+">/g,
        (tag) => images.get(tag)?.(translations) ?? tag,
      );
    },
  };
}

export async function translateWithImages(
  chunk: ContextualCourseTranslationType[],
  chunkSize: number,
  translate: (items: ContextualCourseTranslationType[]) => Promise<string[]>,
) {
  const descriptions: ContextualCourseTranslationType[] = [];
  const plans = chunk.map((item) => {
    const plan = prepareTranslationImages(item.data.base);
    const offset = descriptions.length;
    const { courseTitle, chapterTitle, lessonTitle } = item.context;
    for (const base of plan.labels) {
      descriptions.push({
        data: { ...item.data, base },
        metadata: "Image description",
        context: { courseTitle, chapterTitle, lessonTitle },
      });
    }
    return { plan, offset };
  });
  if (!descriptions.length) return translate(chunk);

  const masked = chunk.map((item, index) => {
    const { plan } = plans[index];
    if (!plan.labels.length) return item;
    return {
      ...item,
      data: { ...item.data, base: plan.masked },
      context: { ...item.context, lessonDescription: undefined },
    };
  });
  const translated = await translate(masked);
  const labels: string[] = [];
  for (let start = 0; start < descriptions.length; start += chunkSize) {
    labels.push(...(await translate(descriptions.slice(start, start + chunkSize))));
  }
  return translated.map((text, index) => {
    const { plan, offset } = plans[index];
    return plan.restore(text, labels.slice(offset, offset + plan.labels.length));
  });
}
