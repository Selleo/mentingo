import { Editor } from "@tiptap/react";
import { describe, expect, it } from "vitest";

import { contentViewerPlugins } from "~/components/RichText/plugins";

import { createLessonDiffPlugin, LESSON_DIFF_PLUGIN_KEY } from "./lessonDiffMarks";

const markDifferences = (saved: string, mine: string) => {
  const editor = new Editor({ extensions: contentViewerPlugins, content: mine });
  const content = editor.getHTML();
  editor.registerPlugin(createLessonDiffPlugin(editor, saved, "Media"));
  const textOf = (tag: string) =>
    [...editor.view.dom.querySelectorAll(tag)].map((element) => element.textContent?.trim());
  return { editor, content, removed: textOf("del"), added: textOf("ins") };
};

describe("lesson difference marks", () => {
  it("marks changed words in place without changing the lesson", () => {
    const { editor, content, removed, added } = markDifferences(
      "<p>Say <strong>hello</strong> within thirty seconds.</p><p>Same line.</p>",
      "<p>Say <strong>hello</strong> within the first minute.</p><p>Same line.</p>",
    );

    expect(removed).toEqual(["thirty seconds."]);
    expect(added).toEqual(["the first minute."]);
    expect(editor.getHTML()).toBe(content);

    editor.unregisterPlugin(LESSON_DIFF_PLUGIN_KEY);
    expect(editor.view.dom.querySelector("del, ins")).toBeNull();
    editor.destroy();
  });

  it("marks only the list item that changed and shows removed lines", () => {
    const { editor, removed, added } = markDifferences(
      "<ul><li><p>Smile</p></li><li><p>Ask one question</p></li></ul><p>Goodbye everyone</p>",
      "<ul><li><p>Smile</p></li><li><p>Ask two questions</p></li></ul>",
    );

    expect(added).toEqual([]);
    expect(removed).toEqual(["Ask one question", "Goodbye everyone"]);
    expect(editor.view.dom.querySelectorAll(".bg-success-50")).toHaveLength(1);
    editor.destroy();
  });
});
