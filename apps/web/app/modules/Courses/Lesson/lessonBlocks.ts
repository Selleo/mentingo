import { Plugin, PluginKey } from "@tiptap/pm/state";
import {
  FilePlus,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  ImageIcon,
  List,
  ListOrdered,
  TextQuote,
  Type,
  Video,
} from "lucide-react";
import { match } from "ts-pattern";

import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";

// Block types and block actions for the lesson edit mode mock. Actions change the lesson in the
// editor only; nothing is saved yet.

export const TEXT_BLOCK_TYPES = [
  { value: "paragraph", icon: Type, labelKey: "richTextEditor.toolbar.format.paragraph" },
  { value: "h1", icon: Heading1, labelKey: "richTextEditor.toolbar.format.h1" },
  { value: "h2", icon: Heading2, labelKey: "richTextEditor.toolbar.format.h2" },
  { value: "h3", icon: Heading3, labelKey: "richTextEditor.toolbar.format.h3" },
  { value: "h4", icon: Heading4, labelKey: "richTextEditor.toolbar.format.h4" },
  { value: "blockquote", icon: TextQuote, labelKey: "studentLessonView.editMode.blockTypes.quote" },
] as const;

export const LIST_BLOCK_TYPES = [
  {
    value: "bulletList",
    icon: List,
    labelKey: "studentLessonView.editMode.blockTypes.bulletList",
  },
  {
    value: "orderedList",
    icon: ListOrdered,
    labelKey: "studentLessonView.editMode.blockTypes.orderedList",
  },
] as const;

export const MEDIA_BLOCK_TYPES = [
  { value: "image", icon: ImageIcon, labelKey: "studentLessonView.editMode.blockTypes.image" },
  { value: "video", icon: Video, labelKey: "studentLessonView.editMode.blockTypes.video" },
  {
    value: "assetLibrary",
    icon: FilePlus,
    labelKey: "studentLessonView.editMode.blockTypes.assetLibrary",
  },
] as const;

/** Types a text block can be switched between. */
export const SWITCHABLE_BLOCK_TYPES = [...TEXT_BLOCK_TYPES, ...LIST_BLOCK_TYPES];

export type SwitchableBlockType = (typeof SWITCHABLE_BLOCK_TYPES)[number]["value"];

export type BlockMoveDirection = "up" | "down";

const HEADING_LEVELS = { h1: 1, h2: 2, h3: 3, h4: 4 } as const;

/** Where a top-level block starts in the document, or null when there is no such block. */
const getBlockOffset = (doc: ProseMirrorNode, blockIndex: number): number | null => {
  if (blockIndex < 0 || blockIndex >= doc.childCount) return null;

  let offset = 0;
  for (let index = 0; index < blockIndex; index += 1) {
    offset += doc.child(index).nodeSize;
  }
  return offset;
};

/**
 * The text a block holds, from the start of its first text line to the end of its last one. The
 * ends have to be in text: a selection ending between list items would spill into the next block.
 */
const getBlockTextRange = (block: ProseMirrorNode, offset: number) => {
  const contentStart = offset + 1;
  if (block.isTextblock) return { from: contentStart, to: contentStart + block.content.size };

  let from: number | null = null;
  let to = contentStart;
  block.descendants((node, position) => {
    if (!node.isTextblock) return true;

    const textStart = contentStart + position + 1;
    from ??= textStart;
    to = textStart + node.content.size;
    return false;
  });

  return { from: from ?? contentStart, to };
};

/** The switchable type of a block, or null for blocks that cannot change type (media). */
export const getSwitchableBlockType = (node: ProseMirrorNode): SwitchableBlockType | null =>
  match(node.type.name)
    .with("paragraph", () => "paragraph" as const)
    .with("heading", () =>
      match(node.attrs.level)
        .with(1, () => "h1" as const)
        .with(2, () => "h2" as const)
        .with(3, () => "h3" as const)
        .with(4, () => "h4" as const)
        .otherwise(() => null),
    )
    .with("bulletList", () => "bulletList" as const)
    .with("orderedList", () => "orderedList" as const)
    .with("blockquote", () => "blockquote" as const)
    .otherwise(() => null);

export const getBlockNode = (editor: Editor, blockIndex: number): ProseMirrorNode | null => {
  const { doc } = editor.state;
  return blockIndex >= 0 && blockIndex < doc.childCount ? doc.child(blockIndex) : null;
};

export const deleteBlock = (editor: Editor, blockIndex: number) => {
  const { doc, tr } = editor.state;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null) return;

  editor.view.dispatch(tr.delete(offset, offset + doc.child(blockIndex).nodeSize));
  // Back to the lesson text, so Cmd/Ctrl+Z brings the block back.
  editor.view.focus();
};

/** Swaps a block with its neighbour. Returns the block's new index. */
export const moveBlock = (
  editor: Editor,
  blockIndex: number,
  direction: BlockMoveDirection,
): number => {
  const { doc, tr } = editor.state;
  const targetIndex = direction === "up" ? blockIndex - 1 : blockIndex + 1;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null || targetIndex < 0 || targetIndex >= doc.childCount) return blockIndex;

  const block = doc.child(blockIndex);
  const blockEnd = offset + block.nodeSize;

  if (direction === "up") {
    const targetOffset = getBlockOffset(doc, targetIndex) ?? offset;
    editor.view.dispatch(tr.delete(offset, blockEnd).insert(targetOffset, block));
  } else {
    const neighbourEnd = blockEnd + doc.child(targetIndex).nodeSize;
    editor.view.dispatch(tr.insert(neighbourEnd, block).delete(offset, blockEnd));
  }

  editor.view.focus();
  return targetIndex;
};

export const setBlockType = (
  editor: Editor,
  blockIndex: number,
  blockType: SwitchableBlockType,
) => {
  const { doc } = editor.state;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null) return;

  const block = doc.child(blockIndex);
  const currentType = getSwitchableBlockType(block);
  if (currentType === null || currentType === blockType) return;

  // Select the block's text, from its first line to its last, so list commands act on every item.
  const textRange = getBlockTextRange(block, offset);
  const chain = editor.chain().focus().setTextSelection(textRange);

  // A list becoming text is unwrapped first; list to list is switched by the list command itself.
  const isTargetList = blockType === "bulletList" || blockType === "orderedList";
  if (!isTargetList && currentType === "bulletList") chain.toggleBulletList();
  if (!isTargetList && currentType === "orderedList") chain.toggleOrderedList();
  // A quote is unwrapped before it becomes anything else.
  if (currentType === "blockquote") chain.toggleBlockquote();

  match(blockType)
    .with("paragraph", () => chain.setParagraph())
    .with("h1", "h2", "h3", "h4", (heading) => chain.setHeading({ level: HEADING_LEVELS[heading] }))
    .with("bulletList", () => chain.toggleBulletList())
    .with("orderedList", () => chain.toggleOrderedList())
    .with("blockquote", () => chain.setParagraph().setBlockquote())
    .exhaustive()
    .run();

  // The whole block was selected only for the command: leave the cursor at its end instead.
  editor.commands.setTextSelection(editor.state.selection.to);
};

/**
 * Puts new text in a block. A text block keeps its type (a heading stays a heading); a list or a
 * quote becomes a paragraph, since the text no longer follows its items.
 */
export const replaceBlockText = (editor: Editor, blockIndex: number, text: string) => {
  const { doc, schema, tr } = editor.state;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null) return;

  const block = doc.child(blockIndex);
  if (block.isTextblock) {
    const contentStart = offset + 1;
    editor.view.dispatch(tr.insertText(text, contentStart, contentStart + block.content.size));
  } else {
    const paragraph = schema.nodes.paragraph.create(null, text ? schema.text(text) : null);
    editor.view.dispatch(tr.replaceWith(offset, offset + block.nodeSize, paragraph));
  }
  editor.view.focus();
};

/** Adds a paragraph with the text right below a block. */
export const insertParagraphAfter = (editor: Editor, blockIndex: number, text: string) => {
  const { doc, schema, tr } = editor.state;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null) return;

  const paragraph = schema.nodes.paragraph.create(null, text ? schema.text(text) : null);
  editor.view.dispatch(tr.insert(offset + doc.child(blockIndex).nodeSize, paragraph));
  editor.view.focus();
};

export const KEEP_BLOCKS_PLUGIN_KEY = new PluginKey("lessonKeepBlocks");

/**
 * Keeps blocks apart while typing: Backspace at the start of a block and Delete at its end would
 * merge it into its neighbour, or remove it once it is empty. Blocks go away only with the delete
 * button; an emptied block stays and shows its placeholder.
 */
export const createKeepBlocksPlugin = () =>
  new Plugin({
    key: KEEP_BLOCKS_PLUGIN_KEY,
    props: {
      handleKeyDown: (view, event) => {
        if (event.key !== "Backspace" && event.key !== "Delete") return false;

        const { empty, $from } = view.state.selection;
        // Only a cursor directly in a top-level text block; lists keep their own key handling.
        if (!empty || $from.depth !== 1 || !$from.parent.isTextblock) return false;

        if (event.key === "Backspace") return $from.parentOffset === 0;
        return $from.parentOffset === $from.parent.content.size;
      },
    },
  });
