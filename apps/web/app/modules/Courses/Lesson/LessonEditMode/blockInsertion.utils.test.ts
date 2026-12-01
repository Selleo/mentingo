import { Editor } from "@tiptap/core";

import { getContentEditorPlugins } from "~/components/RichText/plugins";

import {
  getTopLevelBlockBoundary,
  insertExternalVideoAt,
  insertHeadingAt,
} from "./blockInsertion.utils";

const createEditor = (content: string) =>
  new Editor({
    extensions: getContentEditorPlugins(),
    content,
    editorProps: { handleScrollToSelection: () => true },
  });

const getTopLevelTypes = (editor: Editor) =>
  editor.getJSON().content?.map((node) => {
    if (node.type === "heading") return `h${node.attrs?.level}`;
    return node.type;
  });

describe("block insertion between lesson blocks", () => {
  it("inserts a heading of the chosen level in the gap after a block and places the caret in it", () => {
    const editor = createEditor("<p>First</p><p>Second</p>");

    try {
      const gapAfterFirst = getTopLevelBlockBoundary(editor, 0, "after");
      insertHeadingAt(editor, gapAfterFirst, 2);
      editor.commands.insertContent("New section");

      expect(getTopLevelTypes(editor)).toEqual(["paragraph", "h2", "paragraph"]);
      expect(editor.getJSON().content?.[1]?.content?.[0]?.text).toBe("New section");
    } finally {
      editor.destroy();
    }
  });

  it.each([1, 3, 4] as const)("inserts H%i before the first block", (level) => {
    const editor = createEditor("<p>Only</p>");

    try {
      insertHeadingAt(editor, getTopLevelBlockBoundary(editor, 0, "before"), level);

      expect(getTopLevelTypes(editor)).toEqual([`h${level}`, "paragraph"]);
    } finally {
      editor.destroy();
    }
  });

  it("inserts an external video block from a supported link", () => {
    const editor = createEditor("<p>First</p><p>Second</p>");

    try {
      const inserted = insertExternalVideoAt(
        editor,
        getTopLevelBlockBoundary(editor, 0, "after"),
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      );

      expect(inserted).toBe(true);
      expect(getTopLevelTypes(editor)).toEqual(["paragraph", "video", "paragraph"]);
      expect(editor.getJSON().content?.[1]?.attrs).toMatchObject({
        sourceType: "external",
        provider: "youtube",
      });
    } finally {
      editor.destroy();
    }
  });

  it("does not insert a video for an unsafe link", () => {
    const editor = createEditor("<p>First</p>");

    try {
      const inserted = insertExternalVideoAt(editor, 0, "javascript:alert(1)");

      expect(inserted).toBe(false);
      expect(getTopLevelTypes(editor)).toEqual(["paragraph"]);
    } finally {
      editor.destroy();
    }
  });
});
