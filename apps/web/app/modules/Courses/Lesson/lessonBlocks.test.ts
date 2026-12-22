import { Editor } from "@tiptap/core";

import { contentViewerPlugins } from "~/components/RichText/plugins";

import {
  createKeepBlocksPlugin,
  deleteBlock,
  getBlockIndexAt,
  getBlockNode,
  getSwitchableBlockType,
  insertBlockAt,
  insertParagraphAfter,
  moveBlock,
  replaceBlockText,
  replaceTextRange,
  setBlockType,
} from "./lessonBlocks";

import type { Editor as ReactEditor } from "@tiptap/react";

const LESSON_HTML = [
  "<h2>Intro</h2>",
  "<p>First paragraph</p>",
  "<ul><li><p>One</p></li><li><p>Two</p></li></ul>",
  "<h3>Next heading</h3>",
].join("");

const createdEditors: Editor[] = [];

// Editors are destroyed after each test, so nothing they scheduled (e.g. focus) runs after teardown.
const createEditor = (content = LESSON_HTML) => {
  const editor = new Editor({ extensions: contentViewerPlugins, content });
  createdEditors.push(editor);
  return editor as unknown as ReactEditor;
};

afterEach(() => {
  createdEditors.splice(0).forEach((editor) => editor.destroy());
});

const getBlocks = (editor: ReactEditor) => {
  const blocks: string[] = [];
  editor.state.doc.forEach((node) => {
    blocks.push(`${getSwitchableBlockType(node) ?? node.type.name}: ${node.textContent}`);
  });
  return blocks;
};

describe("lessonBlocks", () => {
  it("adds an empty block of the chosen type at a gap", () => {
    const editor = createEditor();

    insertBlockAt(editor, 0, "h3", "/placeholder.jpg");
    insertBlockAt(editor, 2, "bulletList", "/placeholder.jpg");
    insertBlockAt(editor, editor.state.doc.childCount, "paragraph", "/placeholder.jpg");

    expect(getBlocks(editor)).toEqual([
      "h3: ",
      "h2: Intro",
      "bulletList: ",
      "paragraph: First paragraph",
      "bulletList: OneTwo",
      "h3: Next heading",
      "paragraph: ",
    ]);
  });

  it("adds a placeholder picture for a media block", () => {
    const editor = createEditor();

    insertBlockAt(editor, 1, "video", "/placeholder.jpg");

    expect(editor.state.doc.child(1).type.name).toBe("image");
    expect(editor.state.doc.child(1).attrs.src).toBe("/placeholder.jpg");
  });

  it("deletes a block", () => {
    const editor = createEditor();

    deleteBlock(editor, 1);

    expect(getBlocks(editor)).toEqual(["h2: Intro", "bulletList: OneTwo", "h3: Next heading"]);
  });

  it("leaves an empty paragraph when the last block is deleted", () => {
    const editor = createEditor("<p>Only block</p>");

    deleteBlock(editor, 0);

    expect(getBlocks(editor)).toEqual(["paragraph: "]);
  });

  it("moves a block up and down and returns its new index", () => {
    const editor = createEditor();

    expect(moveBlock(editor, 1, "up")).toBe(0);
    expect(getBlocks(editor).slice(0, 2)).toEqual(["paragraph: First paragraph", "h2: Intro"]);

    expect(moveBlock(editor, 0, "down")).toBe(1);
    expect(getBlocks(editor).slice(0, 2)).toEqual(["h2: Intro", "paragraph: First paragraph"]);
  });

  it("does not move the first block up or the last block down", () => {
    const editor = createEditor();

    expect(moveBlock(editor, 0, "up")).toBe(0);
    expect(moveBlock(editor, 3, "down")).toBe(3);
    expect(getBlocks(editor)[0]).toBe("h2: Intro");
  });

  it("switches a heading level and turns a paragraph into a list", () => {
    const editor = createEditor();

    setBlockType(editor, 0, "h3");
    setBlockType(editor, 1, "orderedList");

    expect(getBlocks(editor).slice(0, 2)).toEqual(["h3: Intro", "orderedList: First paragraph"]);
  });

  it("turns a list into paragraphs without touching the next block", () => {
    const editor = createEditor();

    setBlockType(editor, 2, "paragraph");

    expect(getBlocks(editor)).toEqual([
      "h2: Intro",
      "paragraph: First paragraph",
      "paragraph: One",
      "paragraph: Two",
      "h3: Next heading",
    ]);
  });

  it("switches between list kinds", () => {
    const editor = createEditor();

    setBlockType(editor, 2, "orderedList");

    expect(getBlockNode(editor, 2)?.type.name).toBe("orderedList");
    expect(getBlocks(editor)[3]).toBe("h3: Next heading");
  });

  it("keeps an emptied block when Backspace or Delete would merge it into a neighbour", () => {
    const editor = createEditor();
    editor.registerPlugin(createKeepBlocksPlugin());
    const pressKey = (key: string) =>
      editor.view.someProp("handleKeyDown", (handleKeyDown) =>
        handleKeyDown(editor.view, new KeyboardEvent("keydown", { key })),
      );
    const paragraphStart = editor.state.doc.child(0).nodeSize + 1;

    editor.commands.setTextSelection(paragraphStart);
    expect(pressKey("Backspace")).toBe(true);

    editor.commands.setTextSelection(paragraphStart + "First paragraph".length);
    expect(pressKey("Delete")).toBe(true);

    editor.commands.setTextSelection(paragraphStart + 3);
    expect(pressKey("Backspace")).toBeFalsy();
  });

  it("removes an empty block on Backspace or Delete and keeps the cursor next to it", () => {
    const editor = createEditor("<h2>Title</h2><p></p><p>Body</p><p></p>");
    editor.registerPlugin(createKeepBlocksPlugin());
    const pressKey = (key: string) =>
      editor.view.someProp("handleKeyDown", (handleKeyDown) =>
        handleKeyDown(editor.view, new KeyboardEvent("keydown", { key })),
      );
    const emptyParagraphStart = editor.state.doc.child(0).nodeSize + 1;

    editor.commands.setTextSelection(emptyParagraphStart);
    expect(pressKey("Backspace")).toBe(true);
    expect(getBlocks(editor)).toEqual(["h2: Title", "paragraph: Body", "paragraph: "]);
    expect(editor.state.selection.$from.parent.textContent).toBe("Title");
    expect(editor.state.selection.$from.parentOffset).toBe("Title".length);

    const lastParagraphStart = editor.state.doc.content.size - 1;
    editor.commands.setTextSelection(lastParagraphStart);
    expect(pressKey("Delete")).toBe(true);
    expect(getBlocks(editor)).toEqual(["h2: Title", "paragraph: Body"]);
  });

  it("keeps the only block even when it is empty", () => {
    const editor = createEditor("<p></p>");
    editor.registerPlugin(createKeepBlocksPlugin());

    editor.commands.setTextSelection(1);
    editor.view.someProp("handleKeyDown", (handleKeyDown) =>
      handleKeyDown(editor.view, new KeyboardEvent("keydown", { key: "Backspace" })),
    );

    expect(editor.state.doc.childCount).toBe(1);
  });

  it("turns text into a quote and a quote back into text", () => {
    const editor = createEditor();

    setBlockType(editor, 0, "blockquote");
    expect(getBlocks(editor)[0]).toBe("blockquote: Intro");
    expect(getBlocks(editor)[1]).toBe("paragraph: First paragraph");

    setBlockType(editor, 0, "h2");
    expect(getBlocks(editor).slice(0, 2)).toEqual(["h2: Intro", "paragraph: First paragraph"]);
  });

  it("brings a deleted block back on undo", () => {
    const editor = createEditor();

    deleteBlock(editor, 1);
    editor.commands.undo();

    expect(getBlocks(editor)[1]).toBe("paragraph: First paragraph");
  });

  it("replaces a heading's text and keeps it a heading", () => {
    const editor = createEditor();

    replaceBlockText(editor, 0, "New intro");

    expect(getBlocks(editor)[0]).toBe("h2: New intro");
  });

  it("replaces a list with a paragraph of the new text", () => {
    const editor = createEditor();

    replaceBlockText(editor, 2, "One and two");

    expect(getBlocks(editor).slice(2)).toEqual(["paragraph: One and two", "h3: Next heading"]);
  });

  it("adds a paragraph below a block", () => {
    const editor = createEditor();

    insertParagraphAfter(editor, 0, "Added text");

    expect(getBlocks(editor).slice(0, 3)).toEqual([
      "h2: Intro",
      "paragraph: Added text",
      "paragraph: First paragraph",
    ]);
  });

  it("replaces only a selected part of a paragraph and finds its block", () => {
    const editor = createEditor();
    const paragraphStart = editor.state.doc.child(0).nodeSize + 1;
    const from = paragraphStart + "First ".length;
    const to = from + "paragraph".length;

    expect(getBlockIndexAt(editor, to)).toBe(1);
    replaceTextRange(editor, from, to, "sentence");

    expect(getBlocks(editor)[1]).toBe("paragraph: First sentence");
  });
});
